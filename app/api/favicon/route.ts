import { NextResponse } from 'next/server';
import { getDB } from '@/app/lib/db';
import { extractDriveFileId, fetchDriveImageBytes } from '@/app/lib/gdrive';

const ALLOWED_IMAGE_HOSTS = new Set([
  'lh3.googleusercontent.com',
  'drive.google.com',
  'i.ibb.co',
  'res.cloudinary.com',
  'picsum.photos'
]);

function emptyFaviconResponse() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Cache-Control': 'no-store'
    }
  });
}

export async function GET() {
  try {
    const DBManager = await getDB();
    const settings: any = DBManager.getSettings() || {};
    const rawUrl = (settings.favicon_image_url || '').trim();

    if (!rawUrl) {
      return emptyFaviconResponse();
    }

    // 1. Handle data:image/* URIs directly
    if (rawUrl.startsWith('data:image/')) {
      const match = rawUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+)(;base64)?,(.*)$/i);
      if (match) {
        const mime = match[1];
        const isBase64 = Boolean(match[2]);
        const payload = match[3] || '';
        const body = isBase64
          ? Buffer.from(payload, 'base64')
          : Buffer.from(decodeURIComponent(payload), 'utf8');
        return new NextResponse(body, {
          status: 200,
          headers: {
            'Content-Type': mime,
            'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
            'X-Content-Type-Options': 'nosniff'
          }
        });
      }
    }

    // 2. Handle Google Drive URLs / IDs (works even when the folder is restricted)
    const driveId = extractDriveFileId(rawUrl);
    if (driveId) {
      const driveImg = await fetchDriveImageBytes(driveId);
      if (driveImg) {
        return new NextResponse(driveImg.buffer, {
          status: 200,
          headers: {
            'Content-Type': driveImg.contentType,
            'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
            'X-Content-Type-Options': 'nosniff'
          }
        });
      }
      return emptyFaviconResponse();
    }

    // 3. Handle other allowed remote HTTPS image hosts (SSRF-safe allowlist)
    if (rawUrl.startsWith('https://')) {
      try {
        const parsed = new URL(rawUrl);
        if (ALLOWED_IMAGE_HOSTS.has(parsed.hostname.toLowerCase())) {
          const remoteRes = await fetch(parsed.toString(), {
            headers: { Accept: 'image/*,*/*;q=0.8' },
            redirect: 'follow',
            cache: 'no-store'
          });
          const ct = (remoteRes.headers.get('content-type') || '').toLowerCase();
          if (remoteRes.ok && (ct.startsWith('image/') || ct.includes('octet-stream')) && !ct.includes('text/html')) {
            const buf = await remoteRes.arrayBuffer();
            if (buf.byteLength > 0) {
              return new NextResponse(buf, {
                status: 200,
                headers: {
                  'Content-Type': ct.startsWith('image/') ? ct : 'image/png',
                  'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
                  'X-Content-Type-Options': 'nosniff'
                }
              });
            }
          }
        }
      } catch {
        return emptyFaviconResponse();
      }
    }

    return emptyFaviconResponse();
  } catch {
    return emptyFaviconResponse();
  }
}
