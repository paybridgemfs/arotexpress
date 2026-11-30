import { NextRequest, NextResponse } from 'next/server';
import { getDB } from '@/app/lib/db';
import { authenticateToken } from '@/app/lib/auth';

export async function GET(req: NextRequest) {
  const DBManager = await getDB();
  const authResult = await authenticateToken(req);
  const isAdmin = !authResult.error && (authResult.user as any)?.role === 'admin';

  const rawGroups = DBManager.getGroups();
  const rawCategories = DBManager.getCategories();

  if (isAdmin) {
    return NextResponse.json({
      groups: rawGroups,
      categories: rawCategories
    });
  }

  const safeGroups = (rawGroups || []).map((g: any) => {
    const { image_delete_url, ...rest } = g || {};
    return rest;
  });

  const safeCategories = (rawCategories || []).map((c: any) => {
    const { image_delete_url, ...restCat } = c || {};
    return {
      ...restCat,
      brands: Array.isArray(restCat.brands)
        ? restCat.brands.map((b: any) => {
            const { cost_price, image_delete_url: _bDel, ...restBrand } = b || {};
            return restBrand;
          })
        : []
    };
  });

  return NextResponse.json({
    groups: safeGroups,
    categories: safeCategories
  });
}

export async function POST(req: NextRequest) {
  const authResult = await authenticateToken(req);
  if (authResult.error || (authResult.user as any).role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const DBManager = await getDB();
  const body = await req.json();
  const newCat = await DBManager.addCategory(body);
  return NextResponse.json(newCat);
}
