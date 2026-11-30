import { NextRequest, NextResponse } from 'next/server';
import { getDB } from '@/app/lib/db';
import { authenticateToken } from '@/app/lib/auth';
import { checkRateLimit } from '@/app/lib/rateLimit';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const productId = searchParams.get('product_id');
  const categoryId = searchParams.get('category_id');

  if (!productId || !categoryId) {
    return NextResponse.json({ error: 'Missing product_id or category_id' }, { status: 400 });
  }

  try {
    const DBManager = await getDB();
    const reviews = await DBManager.getProductReviews(productId, categoryId);
    return NextResponse.json({ reviews });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const rateCheck = checkRateLimit(req, 'product_review', 5, 60 * 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: `অনেক বেশি রিভিউ পাঠানো হয়েছে। অনুগ্রহ করে ${rateCheck.resetInSeconds} সেকেন্ড অপেক্ষা করুন।` },
        { status: 429 }
      );
    }

    const body = await req.json();
    const { product_id, category_id, user_name, rating, comment } = body;

    const cleanName = String(user_name || '').trim();
    const cleanComment = String(comment || '').trim();
    const numRating = Number(rating);

    if (!product_id || !category_id) {
      return NextResponse.json({ error: 'পণ্যের তথ্য অসম্পূর্ণ' }, { status: 400 });
    }
    if (cleanName.length < 2 || cleanName.length > 80) {
      return NextResponse.json({ error: 'সঠিক নাম দিন (২ থেকে ৮০ অক্ষরের মধ্যে)' }, { status: 400 });
    }
    if (!Number.isFinite(numRating) || numRating < 1 || numRating > 5) {
      return NextResponse.json({ error: 'রেটিং ১ থেকে ৫ এর মধ্যে হতে হবে' }, { status: 400 });
    }
    if (cleanComment.length > 1000) {
      return NextResponse.json({ error: 'মন্তব্য সর্বোচ্চ ১০০০ অক্ষরের মধ্যে হতে হবে' }, { status: 400 });
    }

    const DBManager = await getDB();
    const result = await DBManager.addProductReview({
      product_id,
      category_id,
      user_name: cleanName,
      rating: Math.round(numRating),
      comment: cleanComment
    });

    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const authResult = await authenticateToken(req);
  if (authResult.error || (authResult.user as any)?.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const idParam = searchParams.get('id');
    const reviewId = parseInt(idParam || '0', 10);
    if (!reviewId) {
      return NextResponse.json({ error: 'Valid review ID required' }, { status: 400 });
    }

    const DBManager = await getDB();
    const deleted = await (DBManager as any).deleteProductReview(reviewId);
    if (!deleted) {
      return NextResponse.json({ error: 'রিভিউ পাওয়া যায়নি' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
