import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { NextRequest } from 'next/server';
import { getDB } from './db';

export function getJwtSecret(): string {
  const envSecret = process.env.JWT_SECRET?.trim();
  if (!envSecret) {
    throw new Error('JWT_SECRET environment variable is not configured.');
  }
  return envSecret;
}

export function signHmacToken(payload: Record<string, any>, ttlSeconds = 900): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const encoded = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getJwtSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyHmacToken<T = Record<string, any>>(token: string | null | undefined): T | null {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;

  const expected = crypto
    .createHmac('sha256', getJwtSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed as T;
  } catch {
    return null;
  }
}

export async function authenticateToken(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return { error: 'লগইন করুন', status: 401 };
  }

  try {
    const user = jwt.verify(token, getJwtSecret()) as any;
    if (user && user.role === 'admin') {
      const DBManager = await getDB();
      if (!user.session_token || !DBManager.validateAdminSession(user.session_token)) {
        return { error: 'পূর্বের সেশন মেয়াদোত্তীর্ণ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।', status: 401 };
      }
    }
    return { user, token };
  } catch (err) {
    return { error: 'মেয়াদোত্তীর্ণ বা অবৈধ টোকেন', status: 403 };
  }
}
