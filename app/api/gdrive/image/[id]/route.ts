import { NextRequest, NextResponse } from 'next/server';
import { fetchDriveImageBytes } from '@/app/lib/gdrive';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const cleanId = (id || '').trim();

  if (!cleanId || !/^[a-zA-Z0-9_-]{10,80}$/.test(cleanId)) {
    return NextResponse.json({ error: 'Invalid file ID' }, { status: 400 });
  }

  const result = await fetchDriveImageBytes(cleanId);
  if (!result) {
    return NextResponse.json({ error: 'Image not found' }, { status: 404 });
  }

  return new NextResponse(result.buffer, {
    status: 200,
    headers: {
      'Content-Type': result.contentType,
      'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}
