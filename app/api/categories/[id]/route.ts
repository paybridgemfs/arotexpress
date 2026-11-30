import { NextRequest, NextResponse } from 'next/server';
import { getDB } from '@/app/lib/db';
import { authenticateToken } from '@/app/lib/auth';
import { deleteDriveFile } from '@/app/lib/gdrive';

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await authenticateToken(req);
  if (authResult.error || (authResult.user as any).role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const DBManager = await getDB();
  const body = await req.json();
  const updated = DBManager.updateCategory(parseInt((await params).id), body);
  if (!updated) return NextResponse.json({ error: 'ক্যাটাগরি পাওয়া যায়নি' }, { status: 404 });
  return NextResponse.json(updated);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await authenticateToken(req);
  if (authResult.error || (authResult.user as any).role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const DBManager = await getDB();
  const catId = parseInt((await params).id);
  const existing = DBManager.getCategories().find((c: any) => c.id === catId);
  if (existing) {
    const deleteTargets = [
      existing.image_delete_url || existing.icon,
      ...(existing.brands || []).map((b: any) => b.image_delete_url || b.image)
    ].filter(Boolean);
    for (const target of deleteTargets) {
      if (typeof target === 'string' && (target.startsWith('gdrive:') || target.includes('drive.google.com') || target.includes('googleusercontent.com') || target.includes('/api/gdrive/image/'))) {
        deleteDriveFile(target).catch(() => {});
      }
    }
  }
  DBManager.deleteCategory(catId);
  return NextResponse.json({ success: true });
}
