import { NextRequest, NextResponse } from 'next/server';
import { getDB } from '@/app/lib/db';
import { authenticateToken } from '@/app/lib/auth';

export async function GET(req: NextRequest) {
  const authResult = await authenticateToken(req);
  if (authResult.error || (authResult.user as any).role !== 'rider') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const DBManager = await getDB();
    const orders = DBManager.getRiderOrders((authResult.user as any).id);
    const totalAssigned = orders.length;
    const deliveredOrders = orders.filter((o: any) =>
      o.status === 'delivered' || o.status === 'ডেলিভার্ড' || o.status === 'সম্পন্ন'
    );
    const activeOrders = orders.filter((o: any) =>
      [
        'shipped',
        'processing',
        'pending',
        'প্রসেসিং',
        'পেন্ডিং',
        'পাঠানো হয়েছে',
        'ডেলিভারিতে আছে',
        'অন-ডেলিভারি',
        'অন-ওয়ে'
      ].includes(o.status)
    );

    const totalDelivered = deliveredOrders.length;
    const totalActive = activeOrders.length;

    const totalCashCollected = deliveredOrders.reduce((sum: number, o: any) => {
      const m = String(o.payment_method || '').toLowerCase();
      const isCOD = !m || m === 'cod' || m.includes('cash') || m.includes('ক্যাশ');
      return isCOD ? sum + (Number(o.total_amount) || 0) : sum;
    }, 0);
    const totalDeliveredValue = deliveredOrders.reduce((sum: number, o: any) => sum + (Number(o.total_amount) || 0), 0);
    
    return NextResponse.json({
      totalAssigned,
      totalDelivered,
      totalActive,
      totalCashCollected,
      totalDeliveredValue
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
