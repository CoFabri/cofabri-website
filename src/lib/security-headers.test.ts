import { describe, expect, it } from 'vitest';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nextConfig = require('../../next.config.js');

type Rule = { source: string; headers: { key: string; value: string }[] };

// Mirrors Next: every matching rule applies in order and a later rule replaces the same header key.
async function headersFor(path: string): Promise<Record<string, string>> {
  const rules: Rule[] = await nextConfig.headers();
  const out: Record<string, string> = {};
  for (const rule of rules) {
    const pattern = new RegExp(`^${rule.source.replace('/:path*', '(?:/.*)?')}$`);
    if (!pattern.test(path)) continue;
    for (const { key, value } of rule.headers) out[key.toLowerCase()] = value;
  }
  return out;
}

describe('page Content Security Policy', () => {
  it.each(['/', '/about', '/support', '/knowledge-base/x'])('enforces the full policy on %s', async (path) => {
    const headers = await headersFor(path);
    const csp = headers['content-security-policy'];
    for (const directive of [
      "default-src 'self'", "script-src 'self'", "connect-src 'self'", "object-src 'none'", "base-uri 'self'",
      "form-action 'self'", "frame-ancestors 'self'", 'report-uri /api/csp-report',
    ]) {
      expect(csp).toContain(directive);
    }
    expect(csp).not.toContain("'unsafe-eval'");
    expect(headers['content-security-policy-report-only']).toBeUndefined();
    expect(headers['x-frame-options']).toBe('SAMEORIGIN');
  });

  it('enforces it on /preview without adding a framing restriction there', async () => {
    const headers = await headersFor('/preview/article/1');
    expect(headers['content-security-policy']).toContain("script-src 'self'");
    expect(headers['content-security-policy']).not.toContain('frame-ancestors');
    expect(headers['x-frame-options']).toBeUndefined();
  });

  it('leaves /api to the routes’ own policies', async () => {
    const headers = await headersFor('/api/status-widget');
    expect(headers['content-security-policy']).toBeUndefined();
    expect(headers['content-security-policy-report-only']).toBeUndefined();
  });
});
