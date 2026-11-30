import { NextRequest, NextResponse } from 'next/server';
import { getDB } from '@/app/lib/db';
import { authenticateToken, verifyHmacToken } from '@/app/lib/auth';
import {
  verifyPaymentWithRetry,
  normalizePaymentSender,
  DEFAULT_PAYMENT_VERIFY_API_URL,
  DEFAULT_PAYMENT_VERIFY_API_KEY
} from '@/server/paymentVerification';

export async function GET(req: NextRequest) {
  const authResult = await authenticateToken(req);
  if (authResult.error) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const DBManager = await getDB();
  const userPayload = authResult.user as any;
  if (userPayload.role === 'admin') {
    return NextResponse.json(DBManager.getOrders());
  }
  const regularOrders = (DBManager.getOrdersByUserId(userPayload.id) || []).map((o: any) => ({ ...o, is_package_order: false }));
  const packageOrders = (DBManager.getPackageOrdersByUserId(userPayload.id) || []).map((o: any) => ({ ...o, is_package_order: true }));
  const allOrders = [...regularOrders, ...packageOrders].sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
  return NextResponse.json(allOrders);
}

export async function POST(req: NextRequest) {
  const authResult = await authenticateToken(req);
  if (authResult.error) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const DBManager = await getDB();
    const body = await req.json();
    const {
      customer_name,
      customer_phone,
      delivery_address,
      delivery_area,
      payment_method,
      sender_number,
      trx_id,
      items,
      subtotal,
      delivery_fee,
      total_amount
    } = body;

    if (!customer_name || !customer_phone || !delivery_address || !delivery_area || !payment_method) {
      return NextResponse.json({ error: 'সকল তথ্য সঠিকভাবে দিন' }, { status: 400 });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'কার্টে কোনো পণ্য নেই' }, { status: 400 });
    }

    // Server-side price calculation and validation
    const categories = DBManager.data.categories || [];
    let serverSubtotal = 0;
    const verifiedItems = items.map((item: any) => {
      const qty = Math.max(1, Number(item.qty) || 1);
      let brand: any = null;
      const pId = item.productId || item.product_id || item.id;
      if (pId) {
        for (const cat of categories) {
          const b = cat.brands?.find((b: any) => b.id === pId);
          if (b) {
            brand = b;
            break;
          }
        }
      }
      if (!brand) {
        for (const cat of categories) {
          if (cat.id === item.catId) {
            const b = cat.brands?.find((b: any) => b.name === item.brand);
            if (b) {
              brand = b;
              break;
            }
          }
        }
      }

      const verifiedPrice = brand ? Number(brand.price) || 0 : (Number(item.price) || 0);
      serverSubtotal += verifiedPrice * qty;

      return {
        ...item,
        price: verifiedPrice,
        qty
      };
    });

    // Server-side delivery fee calculation
    const settings = DBManager.getSettings();
    const deliveryAreas = DBManager.getDeliveryAreas();
    const matchedArea = deliveryAreas.find(
      (a: any) => a.name?.trim().toLowerCase() === String(delivery_area).trim().toLowerCase()
    );
    const serverDeliveryFee = matchedArea && matchedArea.charge !== undefined
      ? Number(matchedArea.charge)
      : (Number(settings.default_delivery_fee) || 0);

    const calculatedTotal = serverSubtotal + serverDeliveryFee;

    // Check if the selected payment is COD or online payment (bKash, Nagad, Rocket)
    const methodStr = String(payment_method || '').toLowerCase();
    const isCod = methodStr === 'cod' || methodStr.includes('ক্যাশ') || methodStr.includes('cash');

    const userPayload = authResult.user as any;
    let payment_status = isCod ? 'unpaid' : 'pending';
    let payment_verified_at: string | null = null;
    let payment_verified_data: any = null;
    let effectiveTrxId = String(trx_id || '').trim();

    if (!isCod) {
      const senderKey = normalizePaymentSender(payment_method);
      const tokenPayload = verifyHmacToken<{
        purpose?: string;
        userId?: number;
        sender?: string;
        amount?: number;
        trxId?: string;
        number?: string;
      }>(body.verification_token);

      const hasValidSignedVerification = Boolean(
        tokenPayload &&
        tokenPayload.purpose === 'payment_verified' &&
        tokenPayload.userId === userPayload.id &&
        tokenPayload.sender === senderKey &&
        Math.round(Number(tokenPayload.amount || 0)) === Math.round(calculatedTotal)
      );

      if (hasValidSignedVerification && tokenPayload) {
        effectiveTrxId = String(tokenPayload.trxId || effectiveTrxId || '').trim();
        if (effectiveTrxId) {
          const trxCheck = DBManager.isTrxIdUsed(effectiveTrxId);
          if (trxCheck.used) {
            return NextResponse.json({
              error: `TrxID "${effectiveTrxId}" টি ইতিমধ্যে পূর্বে ব্যবহার করা হয়েছে!`,
              verified: false,
              code: 'ALREADY_VERIFIED'
            }, { status: 400 });
          }
        }
        payment_status = 'verified';
        payment_verified_at = new Date().toISOString();
        payment_verified_data = {
          ...(body.verified_payment_data && typeof body.verified_payment_data === 'object' ? body.verified_payment_data : {}),
          trxId: effectiveTrxId,
          amount: calculatedTotal,
          sender: senderKey,
          number: tokenPayload.number || sender_number || ''
        };
      } else if ((settings as any).payment_verify_enabled !== false) {
        if (effectiveTrxId) {
          const trxCheck = DBManager.isTrxIdUsed(effectiveTrxId);
          if (trxCheck.used) {
            return NextResponse.json({
              error: `TrxID "${effectiveTrxId}" টি ইতিমধ্যে পূর্বে ব্যবহার করা হয়েছে (${trxCheck.orderType === 'package_orders' ? 'প্যাকেজ অর্ডার' : 'সাধারণ অর্ডার'} #${trxCheck.order?.order_code || trxCheck.order?.id})! এই TrxID দিয়ে কোনোভাবেই অর্ডার প্লেস করা যাবে না।`,
              verified: false,
              code: 'ALREADY_VERIFIED'
            }, { status: 400 });
          }
        }

        const apiUrl = (settings.payment_verify_api_url || DEFAULT_PAYMENT_VERIFY_API_URL).trim();
        const apiKey = (settings.payment_verify_api_key || DEFAULT_PAYMENT_VERIFY_API_KEY).trim();

        const verifyResult = await verifyPaymentWithRetry({
          apiUrl,
          apiKey,
          trxId: effectiveTrxId || undefined,
          sender: senderKey,
          number: String(sender_number || '').trim(),
          amount: calculatedTotal,
          maxAttempts: 3
        });

        if (!verifyResult || verifyResult.verified !== true || verifyResult.code !== 'VERIFIED_SUCCESS') {
          return NextResponse.json({
            error: verifyResult?.message || 'পেমেন্ট যাচাইকরণ ব্যর্থ হয়েছে। শুধুমাত্র সফল ভেরিফিকেশন (VERIFIED_SUCCESS) পেলেই অর্ডার সম্পন্ন হবে।',
            verified: false,
            code: verifyResult?.code || 'VERIFICATION_FAILED',
            details: verifyResult?.data || verifyResult?.raw,
            attemptsMade: verifyResult?.attemptsMade || 3
          }, { status: 400 });
        }

        effectiveTrxId = String(verifyResult.data?.trxId || effectiveTrxId || '').trim();
        if (effectiveTrxId) {
          const gatewayTrxCheck = DBManager.isTrxIdUsed(effectiveTrxId);
          if (gatewayTrxCheck.used) {
            return NextResponse.json({
              error: `TrxID "${effectiveTrxId}" টি ইতিমধ্যে পূর্বে ব্যবহার করা হয়েছে!`,
              verified: false,
              code: 'ALREADY_VERIFIED'
            }, { status: 400 });
          }
        }

        payment_status = 'verified';
        payment_verified_at = new Date().toISOString();
        payment_verified_data = verifyResult.data || {
          trxId: effectiveTrxId,
          amount: calculatedTotal,
          sender: senderKey,
          number: sender_number
        };
      } else {
        // Auto payment verification disabled by admin: allow manual review if trx_id not reused
        if (effectiveTrxId) {
          const trxCheck = DBManager.isTrxIdUsed(effectiveTrxId);
          if (trxCheck.used) {
            return NextResponse.json({
              error: `TrxID "${effectiveTrxId}" টি ইতিমধ্যে পূর্বে ব্যবহার করা হয়েছে!`,
              verified: false,
              code: 'ALREADY_VERIFIED'
            }, { status: 400 });
          }
        }
        payment_status = 'pending';
      }
    }

    const order = DBManager.createOrder({
      user_id: userPayload.id,
      customer_name,
      customer_phone,
      delivery_address,
      delivery_area,
      payment_method,
      sender_number: sender_number || '',
      trx_id: effectiveTrxId,
      items_json: verifiedItems,
      subtotal: serverSubtotal,
      delivery_fee: serverDeliveryFee,
      total_amount: calculatedTotal,
      payment_status,
      payment_verified_at,
      payment_verified_data
    });

    DBManager.saveUserCart(userPayload.id, {});

    return NextResponse.json(order);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
