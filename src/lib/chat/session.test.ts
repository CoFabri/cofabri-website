import { describe, expect, it } from 'vitest';
import {
  CHAT_COOKIE,
  CHAT_TTL_SECONDS,
  chatCookieHeader,
  readChatCookie,
  signChatToken,
  verifyChatToken,
} from './session';

const SECRET = 'test-secret-value';
const IP = '203.0.113.9';

describe('chat session token', () => {
  it('verifies a fresh token', () => {
    const now = 1_000_000;
    expect(verifyChatToken(SECRET, IP, signChatToken(SECRET, IP, now), now + 1000)).toBe(true);
  });
  it('expires after the ttl', () => {
    const now = 1_000_000;
    const token = signChatToken(SECRET, IP, now);
    expect(verifyChatToken(SECRET, IP, token, now + CHAT_TTL_SECONDS * 1000 - 1)).toBe(true);
    expect(verifyChatToken(SECRET, IP, token, now + CHAT_TTL_SECONDS * 1000 + 1)).toBe(false);
  });
  it('rejects a different secret, a tampered payload and a tampered signature', () => {
    const now = 1_000_000;
    const token = signChatToken(SECRET, IP, now);
    const [payload, sig] = token.split('.');
    expect(verifyChatToken('other-secret', IP, token, now)).toBe(false);
    expect(verifyChatToken(SECRET, IP, `${Number(payload) + 99999999}.${sig}`, now)).toBe(false);
    expect(verifyChatToken(SECRET, IP, `${payload}.${sig.slice(0, -2)}xx`, now)).toBe(false);
  });
  it('only verifies for the network that passed the check', () => {
    const token = signChatToken(SECRET, IP, 1);
    expect(verifyChatToken(SECRET, '198.51.100.7', token, 1)).toBe(false);
    const v6 = signChatToken(SECRET, '2001:db8:1:2::10', 1);
    expect(verifyChatToken(SECRET, '2001:db8:1:2:ffff::1', v6, 1)).toBe(true);
    expect(verifyChatToken(SECRET, '2001:db8:1:3::10', v6, 1)).toBe(false);
  });
  it('rejects malformed, empty and missing tokens', () => {
    for (const token of ['', 'abc', 'a.b.c', '123.', '.abc', 'notnumber.abc', null, undefined]) {
      expect(verifyChatToken(SECRET, IP, token as string | null | undefined, 1)).toBe(false);
    }
    expect(verifyChatToken('', IP, signChatToken(SECRET, IP, 1), 1)).toBe(false);
  });
});

describe('cookie helpers', () => {
  it('builds an httpOnly cookie scoped to the chat route', () => {
    const header = chatCookieHeader('tok', true);
    expect(header).toContain(`${CHAT_COOKIE}=tok`);
    expect(header).toContain(`Max-Age=${CHAT_TTL_SECONDS}`);
    expect(header).toContain('Path=/api/chat');
    expect(header).toContain('HttpOnly');
    expect(header).toContain('SameSite=Lax');
    expect(header).toContain('Secure');
    expect(chatCookieHeader('tok', false)).not.toContain('Secure');
  });
  it('reads the chat cookie from a cookie header', () => {
    expect(readChatCookie(`a=1; ${CHAT_COOKIE}=tok.sig; b=2`)).toBe('tok.sig');
    expect(readChatCookie('a=1')).toBeNull();
    expect(readChatCookie(null)).toBeNull();
  });
});
