/**
 * Payment Verification Service
 * Handles secure server-side verification for bKash, Nagad, and Rocket payments
 * with automatic 3-attempt retry logic.
 */

export interface PaymentVerificationParams {
  apiUrl?: string;
  apiKey?: string;
  trxId?: string;
  sender: 'bkash' | 'nagad' | '16216' | 'rocket' | 'upay' | string;
  number?: string;
  amount: number;
  maxAttempts?: number;
}

export interface PaymentVerificationResult {
  success: boolean;
  verified: boolean;
  code: string;
  message: string;
  data?: any;
  raw?: any;
  attemptsMade?: number;
}

/**
 * Normalizes provider / sender to standard format:
 * - bkash -> "bkash"
 * - nagad -> "nagad"
 * - rocket -> "16216" (as explicitly specified: "rocket hole 16216 jabe")
 * - upay -> "upay"
 */
export function normalizePaymentSender(methodCodeOrName: string): string {
  const str = (methodCodeOrName || '').toLowerCase().trim();
  if (str.includes('rocket') || str.includes('রকেট') || str === '16216' || str.includes('dbbl')) {
    return '16216';
  }
  if (str.includes('nagad') || str.includes('নগদ')) {
    return 'nagad';
  }
  if (str.includes('upay') || str.includes('উপায়')) {
    return 'upay';
  }
  if (str.includes('bkash') || str.includes('বিকাশ')) {
    return 'bkash';
  }
  return str;
}

/**
 * Default fallback credentials from server environment variables
 */
export const DEFAULT_PAYMENT_VERIFY_API_URL = (process.env.PAYMENT_VERIFY_API_URL || '').trim();
export const DEFAULT_PAYMENT_VERIFY_API_KEY = (process.env.PAYMENT_VERIFY_API_KEY || '').trim();

/**
 * Executes a single HTTP POST request to the external verification server
 */
async function callVerificationApi(
  apiUrl: string,
  apiKey: string,
  payload: { sender: string; amount: number; number?: string; trxId?: string },
  timeoutMs: number = 7000
): Promise<{ status: number; ok: boolean; data: any }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey.trim()
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    clearTimeout(timer);

    let data: any;
    try {
      data = await res.json();
    } catch {
      data = { message: await res.text() };
    }

    return { status: res.status, ok: res.ok, data };
  } catch (err: any) {
    clearTimeout(timer);
    throw err;
  }
}

export async function verifyPaymentWithRetry(
  params: PaymentVerificationParams
): Promise<PaymentVerificationResult> {
  const {
    apiUrl = DEFAULT_PAYMENT_VERIFY_API_URL,
    apiKey = DEFAULT_PAYMENT_VERIFY_API_KEY,
    trxId,
    sender,
    number,
    amount,
    maxAttempts = 1
  } = params;

  const targetApiUrl = (apiUrl || DEFAULT_PAYMENT_VERIFY_API_URL).trim();
  const targetApiKey = (apiKey || DEFAULT_PAYMENT_VERIFY_API_KEY).trim();

  if (!targetApiUrl) {
    return {
      success: false,
      verified: false,
      code: 'API_URL_MISSING',
      message: 'পেমেন্ট ভেরিফিকেশন API URL কনফিগার করা হয়নি।'
    };
  }

  if (!targetApiKey) {
    return {
      success: false,
      verified: false,
      code: 'API_KEY_MISSING',
      message: 'পেমেন্ট ভেরিফিকেশন API Key (x-api-key) কনফিগার করা হয়নি।'
    };
  }

  const cleanTrxId = (trxId || '').trim();
  const cleanNumber = (number || '').trim().replace(/[^0-9]/g, '');
  const cleanSender = normalizePaymentSender(sender);
  const numAmount = Math.round(Number(amount) || 0);

  if (!cleanNumber && !cleanTrxId) {
    return {
      success: false,
      verified: false,
      code: 'MISSING_PAYMENT_IDENTIFIER',
      message: 'গ্রাহকের প্রেরক মোবাইল নম্বর অথবা TrxID প্রদান করুন।'
    };
  }

  const payload: { sender: string; amount: number; number?: string; trxId?: string } = {
    sender: cleanSender,
    amount: numAmount
  };

  if (cleanNumber) {
    payload.number = cleanNumber;
  }
  if (cleanTrxId) {
    payload.trxId = cleanTrxId;
  }

  const attemptsToRun = Math.max(1, maxAttempts);
  let lastResponse: any = null;
  let attemptsMade = 0;

  for (let attempt = 1; attempt <= attemptsToRun; attempt++) {
    attemptsMade = attempt;
    try {
      const res = await callVerificationApi(targetApiUrl, targetApiKey, payload);
      lastResponse = res.data;

      const responseCode = String(res.data?.code || '').trim().toUpperCase();
      const explicitSuccess =
        responseCode === 'VERIFIED_SUCCESS' ||
        (res.status === 200 && (res.data?.verified === true || res.data?.success === true) && !responseCode);

      if (res.status === 200 && explicitSuccess) {
        return {
          success: true,
          verified: true,
          code: 'VERIFIED_SUCCESS',
          message: res.data?.message || 'পেমেন্ট সফলভাবে যাচাই হয়েছে।',
          data: res.data?.data || res.data,
          raw: res.data,
          attemptsMade
        };
      }

      if (res.status === 409 || responseCode === 'ALREADY_VERIFIED') {
        return {
          success: false,
          verified: false,
          code: 'ALREADY_VERIFIED',
          message: 'এই লেনদেনটি ইতিমধ্যে পূর্বে ব্যবহার বা ভেরিফাই করা হয়েছে! নতুন লেনদেন করুন।',
          data: res.data?.data,
          raw: res.data,
          attemptsMade
        };
      }

      if (res.status === 422 || responseCode === 'AMOUNT_MISMATCH') {
        const exp = res.data?.data?.expectedAmount || numAmount;
        const act = res.data?.data?.actualAmount;
        return {
          success: false,
          verified: false,
          code: 'AMOUNT_MISMATCH',
          message: `টাকার পরিমাণের অমিল! অর্ডারের মোট বিল ৳${exp}, কিন্তু লেনদেনে পাওয়া গেছে ৳${act !== undefined ? act : 'ভিন্ন পরিমাণ'}।`,
          data: res.data?.data,
          raw: res.data,
          attemptsMade
        };
      }

      if (res.status === 401 || res.status === 403) {
        return {
          success: false,
          verified: false,
          code: 'UNAUTHORIZED_API_KEY',
          message: 'পেমেন্ট ভেরিফিকেশন API কি (x-api-key) অকার্যকর বা অনুমোদনহীন।',
          raw: res.data,
          attemptsMade
        };
      }

      // 404 / TRANSACTION_NOT_FOUND: continue loop if more retry attempts remain
      if (res.status === 404 || responseCode === 'TRANSACTION_NOT_FOUND') {
        lastResponse = { ...res.data, code: 'TRANSACTION_NOT_FOUND' };
      }
    } catch (netErr: any) {
      lastResponse = { error: netErr.message, code: 'NETWORK_ERROR' };
    }

    if (attempt < attemptsToRun) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }

  // All attempts exhausted or non-VERIFIED_SUCCESS
  const finalCode = lastResponse?.code || 'TRANSACTION_NOT_FOUND';
  let bengaliMessage = 'পেমেন্ট এখনও মেলেনি। এসএমএস বা পেমেন্টের জন্য অপেক্ষা করা হচ্ছে...';

  if (String(finalCode).toUpperCase() === 'ALREADY_VERIFIED') {
    bengaliMessage = 'এই লেনদেনটি ইতিমধ্যে পূর্বে ব্যবহার করা হয়েছে!';
  } else if (String(finalCode).toUpperCase() === 'AMOUNT_MISMATCH') {
    bengaliMessage = 'টাকার পরিমাণের অমিল পাওয়া গেছে! অনুগ্রহ করে অর্ডারের সম্পূর্ণ টাকা পরিশোধ করুন।';
  } else if (String(finalCode).toUpperCase() === 'TRANSACTION_NOT_FOUND') {
    bengaliMessage = 'কোনো লেনদেন এখনও খুঁজে পাওয়া যায়নি। অনুগ্রহ করে পেমেন্ট সম্পূর্ণ করুন।';
  }

  return {
    success: false,
    verified: false,
    code: finalCode,
    message: bengaliMessage,
    data: lastResponse?.data,
    raw: lastResponse,
    attemptsMade
  };
}
