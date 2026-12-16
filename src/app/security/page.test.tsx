import { describe, expect, it, vi, afterEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';

vi.mock('@/lib/api-health', () => ({ getApiHealth: vi.fn(async () => 'down') }));

import SecurityPage, { metadata } from './page';
import { middleware } from '@/middleware';

const html = renderToStaticMarkup(<SecurityPage />);
const text = html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

describe('/security page', () => {
  it('has the approved headings in Title Case, in order', () => {
    const h1 = [...html.matchAll(/<h1[^>]*>(.*?)<\/h1>/g)].map((m) => m[1]);
    const h2 = [...html.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map((m) => m[1]);
    expect(h1).toEqual(['Security']);
    expect(h2).toEqual([
      'Report a Security Concern',
      'Please Do',
      'Please Do Not',
      'No Bug Bounty',
      'How We Protect Data',
      'What We Do Not Claim',
      'More',
    ]);
  });

  it('names security@cofabri.com and links Subprocessors, Legal and Status', () => {
    expect(html).toContain('href="mailto:security@cofabri.com"');
    for (const href of ['/legal/subprocessors', '/legal', '/status']) expect(html).toContain(`href="${href}"`);
  });

  it('keeps the disclosure window vague and says there is no bug bounty', () => {
    expect(text).toContain('reasonable time');
    expect(text).not.toMatch(/\b\d+\s*(?:days?|hours?|weeks?|business)\b/i);
    expect(text).toContain('We do not run a bug bounty program');
  });

  it('is reachable but not indexed, with a canonical URL', () => {
    expect(metadata.robots).toEqual({ index: false, follow: true });
    expect(metadata.alternates?.canonical).toBe('https://cofabri.com/security');
  });

  it('makes none of the forbidden claims', () => {
    // Certifications may appear only in the "do not claim" sentence.
    const withoutDisclaimer = text.replace(/CoFabri does not claim[^.]*\./, '');
    expect(withoutDisclaimer).not.toMatch(/SOC ?2|ISO ?27001|HIPAA|PCI|penetration/i);
    expect(text).not.toMatch(/two-step|second step|multi-?factor|\bMFA\b|\b2FA\b|passkey|authenticator/i);
    expect(text).not.toMatch(/restore|backup|encrypt|AES|TLS|HTTPS/i);
    expect(text).not.toMatch(/\bwe (?:protect|encrypt|monitor|audit)\b/);
    expect(text).not.toMatch(/Supabase|Vercel|Stripe|Cloudflare|Resend|GoHighLevel|Plaid|Sentry|Amazon|AWS/i);
    expect(text).not.toMatch(/[a-z0-9-]+\.(?:vercel\.app|supabase\.co)|\b\d{1,3}(?:\.\d{1,3}){3}\b/i);
    expect(text).not.toMatch(/incident|breach|exception|known gap/i);
  });

  it('gives the health products no security statements, only a pointer for reporting', () => {
    const mentions = text.match(/[^.]*\b(?:Medoura|Praxis|RxBridge)\b[^.]*\./g) ?? [];
    expect(mentions).toHaveLength(1);
    expect(mentions[0]).toContain('point to this page for reporting');
  });
});

describe('/.well-known/security.txt', () => {
  const file = readFileSync(path.resolve(__dirname, '../../../public/.well-known/security.txt'), 'utf8');
  const fields = Object.fromEntries(file.trim().split('\n').map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]));

  it('has exactly the five RFC 9116 fields we publish', () => {
    expect(Object.keys(fields)).toEqual(['Contact', 'Expires', 'Preferred-Languages', 'Canonical', 'Policy']);
    expect(fields.Contact).toBe('mailto:security@cofabri.com');
    expect(fields['Preferred-Languages']).toBe('en');
    expect(fields.Canonical).toBe('https://cofabri.com/.well-known/security.txt');
    expect(fields.Policy).toBe('https://cofabri.com/security');
  });

  it('expires 2027-12-11 in ISO 8601 and has not expired yet', () => {
    expect(fields.Expires).toBe('2027-12-11T00:00:00.000Z');
    expect(new Date(fields.Expires).getTime()).toBeGreaterThan(Date.now());
  });

  it('lists no Encryption or Acknowledgments line (no key or hall of fame exists)', () => {
    expect(file).not.toMatch(/^(?:Encryption|Acknowledgments):/m);
  });
});

describe('middleware and security routes', () => {
  afterEach(() => vi.clearAllMocks());

  it('passes /.well-known/security.txt through untouched, even in an API outage', async () => {
    const res = await middleware(new NextRequest('https://cofabri.com/.well-known/security.txt'));
    expect(res.status).toBe(200);
    expect(res.headers.get('location')).toBeNull();
    expect(res.headers.get('x-middleware-rewrite')).toBeNull();
  });

  it('does not redirect /security', async () => {
    const res = await middleware(new NextRequest('https://cofabri.com/security'));
    expect(res.headers.get('location')).toBeNull();
  });
});
