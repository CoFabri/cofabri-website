import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { DocsAccess } from '@/lib/developer-portal/docs-access';

const state = vi.hoisted(() => ({ access: { state: 'signed-out' } as unknown }));
vi.mock('@/lib/developer-portal/docs-access', () => ({ getDocsAccess: vi.fn(async () => state.access) }));
// Next's data cache only exists inside Next. This stand-in keeps the rule that matters: a read that throws saves nothing.
const store = vi.hoisted(() => new Map<string, unknown>());
vi.mock('next/cache', () => ({
  unstable_cache: (read: () => Promise<unknown>, key: string[]) => async () => {
    const value = await read();
    store.set(key.join('|'), value);
    return value;
  },
}));
vi.mock('@/lib/api-client', () => ({
  getApp: vi.fn(async (id: string) => ({ id: id.toLowerCase(), name: `App ${id}`, url: 'https://elsewhere.example', status: 'Live' })),
}));

import { getDocsAccess } from '@/lib/developer-portal/docs-access';
import AppDocsPage, { generateMetadata } from './page';
import { GET } from './files/[file]/route';

const GATED = ['rx-bridge', 'praxis', 'medoura'];
const ENV: Record<string, string> = { 'rx-bridge': 'RX_BRIDGE_DOCS_SPEC_SECRET', praxis: 'PRAXIS_DOCS_SPEC_SECRET', medoura: 'MEDOURA_DOCS_SPEC_SECRET' };
const spec = {
  openapi: '3.1.0',
  info: { title: 'T', version: '1' },
  paths: { '/api/v1/marker-path': { get: { summary: 'Marker' } }, '/api/internal/x': { get: {} } },
};
const refused: DocsAccess[] = [
  { state: 'signed-out' },
  { state: 'no-account', email: 'dana@example.com' },
  { state: 'unavailable' },
];
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  void url;
  void init;
  return new Response(JSON.stringify(spec));
});

const page = async (appId: string) => renderToStaticMarkup(await AppDocsPage({ params: Promise.resolve({ appId }) }));
const file = (appId: string, name: string) => GET(new Request('https://x.test'), { params: Promise.resolve({ appId, file: name }) });

beforeEach(() => {
  store.clear();
  fetchMock.mockClear();
  vi.mocked(getDocsAccess).mockClear();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('COFABRI_API_BASE_URL', 'https://api.test');
  for (const name of Object.values(ENV)) vi.stubEnv(name, `secret-for-${name}`);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each(GATED)('%s docs', (appId) => {
  it.each(refused)('show nothing about the API when $state, and never read the spec', async (access) => {
    state.access = access;
    for (const id of [appId, appId.toUpperCase()]) {
      const html = await page(id);
      expect(html).not.toMatch(/\/api\/|openapi|llms|marker|webhook|endpoint/i);
      expect(html).toContain('href="/contact"');
      if (access.state !== 'unavailable') expect(html).toContain('Ask your CoFabri contact for an');
      expect(html.includes(`href="https://api.test/web/account?returnDocs=${appId}"`)).toBe(access.state === 'signed-out');
      expect(html).not.toContain('Open Developer Portal');
    }
    for (const name of ['openapi.json', 'llms.txt', 'api-types.ts']) {
      const res = await file(appId, name);
      expect([401, 403, 503]).toContain(res.status);
      expect(res.headers.get('cache-control')).toBe('private, no-store');
      expect(await res.text()).not.toMatch(/marker|\/api\//);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('open for a person with an active account, reading the app with its own secret, uncached and without following redirects', async () => {
    state.access = { state: 'allowed' };
    expect(await page(appId)).toContain('/api/v1/marker-path');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).not.toContain('elsewhere.example');
    expect(init).toEqual({ headers: { Authorization: `Bearer secret-for-${ENV[appId]}` }, cache: 'no-store', redirect: 'error', signal: expect.anything() });
  });

  it('download is filtered and not cached', async () => {
    state.access = { state: 'allowed' };
    const res = await file(appId, 'openapi.json');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(Object.keys((await res.json()).paths)).toEqual(['/api/v1/marker-path']);
  });

  it('say the reference is unavailable when the secret is missing or refused', async () => {
    state.access = { state: 'allowed' };
    vi.stubEnv(ENV[appId], '');
    expect(await page(appId)).toContain('temporarily unavailable');
    expect(fetchMock).not.toHaveBeenCalled();
    vi.stubEnv(ENV[appId], 'wrong');
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 401 }));
    expect(await page(appId)).toContain('temporarily unavailable');
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 401 }));
    expect((await file(appId, 'openapi.json')).status).toBe(502);
  });

  it.each([
    ['a 429 challenge', () => new Response('<html>Checking</html>', { status: 429 })],
    ['a challenge page with status 200', () => new Response('<!doctype html><title>Checking</title>')],
    ['JSON that is not a spec', () => new Response('{"code":"unauthorized"}')],
  ])('never save %s as the docs', async (_name, answer) => {
    state.access = { state: 'allowed' };
    fetchMock.mockImplementationOnce(async () => answer());
    expect(await page(appId)).toContain('temporarily unavailable');
    expect(store.size).toBe(0);
    expect(await page(appId)).toContain('/api/v1/marker-path');
    expect(store.size).toBe(1);
  });

  it('are kept out of search', async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ appId }) });
    expect(meta.robots).toEqual({ index: false, follow: false });
  });
});

it.each([
  ['rx-bridge', 'https://rx-bridge.com'],
  ['praxis', 'https://praxisnp.co'],
  ['medoura', 'https://medoura.co'],
])('%s is read under /api/v1/, the path the firewalls let servers use', async (appId, origin) => {
  state.access = { state: 'allowed' };
  await page(appId);
  expect(fetchMock.mock.calls[0][0]).toBe(`${origin}/api/v1/openapi.json`);
  for (const name of ['llms.txt', 'api-types.ts']) await file('rx-bridge', name);
  for (const [url] of fetchMock.mock.calls) expect(url).toContain('/api/v1/');
});

describe('other apps', () => {
  it.each(['maven-os', 'gathr'])('%s stays public with no sign-in check', async (appId) => {
    state.access = { state: 'signed-out' };
    expect(await page(appId)).toContain('/api/v1/marker-path');
    expect(getDocsAccess).not.toHaveBeenCalled();
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('Authorization');
    expect((await file(appId, 'openapi.json')).status).toBe(404);
  });

  it('a gated app has only its own files', async () => {
    state.access = { state: 'allowed' };
    for (const name of ['constructor', '__proto__', '../x', 'llms.txt']) expect((await file('praxis', name)).status).toBe(404);
    expect((await file('constructor', 'openapi.json')).status).toBe(404);
  });
});
