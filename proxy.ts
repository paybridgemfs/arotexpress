import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function proxy(request: NextRequest) {
  const APP_URL = process.env.APP_URL;
  const { pathname } = request.nextUrl;

  // Bypass origin check for OAuth callbacks, favicon, and public Drive image proxy
  if (
    pathname.startsWith('/api/gdrive/callback') ||
    pathname.startsWith('/api/favicon') ||
    pathname.startsWith('/api/gdrive/image/')
  ) {
    return NextResponse.next();
  }

  // Security check for /api routes
  if (pathname.startsWith('/api')) {
    const origin = request.headers.get('origin');
    const referer = request.headers.get('referer');
    const host = (request.headers.get('host') || '').toLowerCase();
    const forwardedHost = (request.headers.get('x-forwarded-host') || '').split(',')[0].trim().toLowerCase();
    const secFetchSite = request.headers.get('sec-fetch-site');

    // Allow same-origin browser calls
    if (secFetchSite === 'same-origin') {
      return NextResponse.next();
    }

    let appOriginHost = '';
    if (APP_URL) {
      try {
        appOriginHost = new URL(APP_URL).host.toLowerCase();
      } catch {}
    }

    const isAllowedUrl = (urlStr: string | null) => {
      if (!urlStr) return false;
      try {
        const parsed = new URL(urlStr);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
        const parsedHost = parsed.host.toLowerCase();
        const parsedHostname = parsed.hostname.toLowerCase();

        if (appOriginHost && parsedHost === appOriginHost) return true;
        if (host && parsedHost === host) return true;
        if (forwardedHost && parsedHost === forwardedHost) return true;
        if (parsedHostname === 'localhost' || parsedHostname === '127.0.0.1') return true;
        if (parsedHostname.endsWith('.run.app')) return true;
        return false;
      } catch {
        return false;
      }
    };

    if (origin) {
      if (!isAllowedUrl(origin)) {
        return NextResponse.json({ error: 'CORS policy violation' }, { status: 403 });
      }
    } else if (referer) {
      if (!isAllowedUrl(referer)) {
        return NextResponse.json({ error: 'Direct API access is blocked' }, { status: 403 });
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/api/:path*'],
};
