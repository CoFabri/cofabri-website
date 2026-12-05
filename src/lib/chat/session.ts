import { createHmac, timingSafeEqual } from 'node:crypto';
import { limiterKey } from '@/lib/signup-limiter';

export const CHAT_COOKIE = 'cofabri_chat';
export const CHAT_TTL_SECONDS = 30 * 60;

// The signature covers the visitor's network (IPv4 address or IPv6 /64), so a copied cookie does not
// work from elsewhere. The address itself is not stored in the cookie.
function sign(payload: string, ip: string, secret: string): string {
  return createHmac('sha256', secret).update(`${payload}|${limiterKey(ip)}`).digest('base64url');
}

/** A short-lived proof that this browser passed Turnstile: "<expiresAtMs>.<hmac>". */
export function signChatToken(secret: string, ip: string, nowMs: number = Date.now()): string {
  const payload = String(nowMs + CHAT_TTL_SECONDS * 1000);
  return `${payload}.${sign(payload, ip, secret)}`;
}

export function verifyChatToken(secret: string, ip: string, token: string | null | undefined, nowMs: number = Date.now()): boolean {
  if (!secret || !token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, signature] = parts;
  if (!payload || !signature || !/^\d+$/.test(payload)) return false;
  if (Number(payload) < nowMs) return false;
  const expected = Buffer.from(sign(payload, ip, secret));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function chatCookieHeader(token: string, secure: boolean): string {
  return `${CHAT_COOKIE}=${token}; Max-Age=${CHAT_TTL_SECONDS}; Path=/api/chat; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}

export function readChatCookie(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === CHAT_COOKIE) return rest.join('=') || null;
  }
  return null;
}
