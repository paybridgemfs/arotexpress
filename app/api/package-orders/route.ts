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
    return NextResponse.json(DBManager.getPackageOrders());
  }
  const orders = DBManager.getPackageOrdersByUserId(userPayload.id);
  return NextResponse.json(orders);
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
      items
    } = body;

    if (!customer_name || !customer_phone || !delivery_address || !delivery_area || !payment_method) {
      return NextResponse.json({ error: 'সকল তথ্য সঠিকভাবে দিন' }, { status: 400 });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'প্যাকেজে অন্তত একটি পণ্য থাকা আবশ্যক' }, { status: 400 });
    }

    const settings: any = DBManager.getSettings();
    const packageMinItems = Math.max(1, Number(settings.package_min_items) || 1);
    const totalRequestedQty = items.reduce((sum: number, item: any) => sum + Math.max(1, Number(item.qty) || 1), 0);
    if (totalRequestedQty < packageMinItems) {
      return NextResponse.json(
        { error: `প্যাকেজ অর্ডারের জন্য কমপক্ষে ${packageMinItems}টি পণ্য নির্বাচন করুন` },
        { status: 400 }
      );
    }

    const packageProducts = DBManager.data.package_products || [];
    let serverFinalSubtotal = 0;
    let serverDiscountTotal = 0;

    const verifiedPackageItems = [];
    for (const item of items) {
      const qty = Math.max(1, Number(item.qty) || 1);
      const pkgProd = packageProducts.find((p: any) =>
        (item.packageProductId && p.id === item.packageProductId) ||
        (item.id && p.id === item.id) ||
        (item.productId && p.product_id === item.productId) ||
        (item.product_name && p.product_name && p.product_name.trim().toLowerCase() === item.product_name.trim().toLowerCase())
      );

      if (!pkgProd) {
        return NextResponse.json(
          { error: `প্যাকেজ পণ্য "${item.product_name || item.brand || 'অজানা'}" খুঁজে পাওয়া যায়নি` },
          { status: 400 }
        );
      }

      const regularPrice = Number(pkgProd.regular_price) || 0;
      const finalPrice = Number(pkgProd.final_price) || 0;
      const discount = Math.max(0, regularPrice - finalPrice);

      serverFinalSubtotal += finalPrice * qty;
      serverDiscountTotal += discount * qty;

      verifiedPackageItems.push({
        ...item,
        productId: pkgProd.product_id || item.productId,
        packageProductId: pkgProd.id,
        product_name: pkgProd.product_name,
        brand: pkgProd.product_name,
        unit: pkgProd.unit || item.unit || '',
        regular_price: regularPrice,
        final_price: finalPrice,
        price: finalPrice,
        qty
      });
    }

    // Server-side delivery fee calculation
    const deliveryAreas = DBManager.getDeliveryAreas();
    const matchedArea = deliveryAreas.find(
      (a: any) => a.name?.trim().toLowerCase() === String(delivery_area).trim().toLowerCase()
    );
    const serverDeliveryFee = matchedArea && matchedArea.charge !== undefined
      ? Number(matchedArea.charge)
      : (Number(settings.default_delivery_fee) || 0);

    const calculatedTotal = serverFinalSubtotal + serverDeliveryFee;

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
      } else if (settings.payment_verify_enabled !== false) {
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

    const order = await DBManager.createPackageOrder({
      user_id: userPayload.id,
      customer_name,
      customer_phone,
      delivery_address,
      delivery_area,
      payment_method,
      sender_number: sender_number || '',
      trx_id: effectiveTrxId,
      items_json: verifiedPackageItems,
      subtotal: serverFinalSubtotal,
      discount_total: serverDiscountTotal,
      delivery_fee: serverDeliveryFee,
      total_amount: calculatedTotal,
      payment_status,
      payment_verified_at,
      payment_verified_data
    });

    // Clear saved server-side package cart for this user after successful checkout
    try {
      await DBManager.saveUserPackageCart(userPayload.id, {});
    } catch {}

    return NextResponse.json(order);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
