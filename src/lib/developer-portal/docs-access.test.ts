import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const cookie = vi.hoisted(() => ({ value: null as string | null }));
vi.mock('./session', () => ({ getDeveloperPortalAccessToken: async () => cookie.value }));
vi.mock('next/cache', () => ({ unstable_cache: (read: unknown) => read }));

import { getDocsAccess, resetDocsAccess } from './docs-access';

const ID = '3f1c0c9e-5a3b-4a4e-9a52-1b7f3c0d2a10';
const EMAIL = 'dana@example.com';
const APPS = [
  ['rx-bridge', 'https://rx-bridge.com/api/v1/docs-access', 'RX_BRIDGE_DOCS_SPEC_SECRET'],
  ['praxis', 'https://praxisnp.co/api/v1/docs-access', 'PRAXIS_DOCS_SPEC_SECRET'],
  ['medoura', 'https://medoura.co/api/v1/docs-access', 'MEDOURA_DOCS_SPEC_SECRET'],
] as const;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
type Reply = () => Response | Promise<Response>;

let account: Reply;
let app: Record<string, Reply>;
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  void init;
  if (url === 'https://api.test/web/api/account') return account();
  if (app[url]) return app[url]();
  throw new Error(`unexpected call: ${url}`);
});
const appCalls = () => fetchMock.mock.calls.filter(([url]) => url.endsWith('/docs-access'));
const yes: Reply = () => json({ allowed: true });
const no: Reply = () => json({ allowed: false });

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-15T12:00:00Z') });
  resetDocsAccess();
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
  cookie.value = 'session-cookie';
  vi.stubEnv('COFABRI_API_BASE_URL', 'https://api.test');
  for (const [, , env] of APPS) vi.stubEnv(env, `value-of-${env}`);
  account = () => json({ success: true, id: ID, email: EMAIL });
  app = Object.fromEntries(APPS.map(([, url]) => [url, no]));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('getDocsAccess', () => {
  it.each(APPS)('%s: asks that app, with its own secret and the person in the body only', async (appId, url, env) => {
    app[url] = yes;
    expect(await getDocsAccess(appId)).toEqual({ state: 'allowed' });
    const [calledUrl, init] = appCalls()[0];
    expect(calledUrl).toBe(url);
    expect(init).toMatchObject({ method: 'POST', cache: 'no-store', redirect: 'error', headers: { Authorization: `Bearer value-of-${env}` } });
    expect(JSON.parse(init!.body as string)).toEqual({ accountId: ID, email: EMAIL });
  });

  it('an account in one app opens no other app', async () => {
    app[APPS[0][1]] = yes;
    expect((await getDocsAccess('rx-bridge')).state).toBe('allowed');
    expect(await getDocsAccess('praxis')).toEqual({ state: 'no-account', email: EMAIL });
    expect(await getDocsAccess('medoura')).toEqual({ state: 'no-account', email: EMAIL });
  });

  it('is signed-out with no cookie or a rejected one, and asks no app', async () => {
    account = () => json({}, 401);
    expect(await getDocsAccess('praxis')).toEqual({ state: 'signed-out' });
    cookie.value = null;
    expect(await getDocsAccess('praxis')).toEqual({ state: 'signed-out' });
    expect(appCalls()).toHaveLength(0);
  });

  it('keeps a yes for three minutes, for that account and app only, and still checks the sign-in', async () => {
    app[APPS[1][1]] = yes;
    await getDocsAccess('praxis');
    app[APPS[1][1]] = no;
    vi.advanceTimersByTime(2 * 60_000);
    expect((await getDocsAccess('praxis')).state).toBe('allowed');
    expect(appCalls()).toHaveLength(1);
    account = () => json({ id: 'someone-else', email: 'x@example.com' });
    expect((await getDocsAccess('praxis')).state).toBe('no-account');
    account = () => json({}, 401);
    expect((await getDocsAccess('praxis')).state).toBe('signed-out');
    account = () => json({ id: ID, email: EMAIL });
    vi.advanceTimersByTime(60_000 + 1);
    expect((await getDocsAccess('praxis')).state).toBe('no-account');
  });

  it('never keeps a no', async () => {
    expect((await getDocsAccess('praxis')).state).toBe('no-account');
    app[APPS[1][1]] = yes;
    expect((await getDocsAccess('praxis')).state).toBe('allowed');
  });

  it('stops asking the app when one account refreshes over and over', async () => {
    for (let i = 0; i < 10; i++) expect((await getDocsAccess('praxis')).state).toBe('no-account');
    expect((await getDocsAccess('praxis')).state).toBe('unavailable');
    expect(appCalls()).toHaveLength(10);
    vi.advanceTimersByTime(5 * 60_000);
    expect((await getDocsAccess('praxis')).state).toBe('no-account');
  });

  it.each<[string, Reply]>([
    ['is down', () => Promise.reject(new TypeError('fetch failed'))],
    ['cannot check (503)', () => json({}, 503)],
    ['refuses the secret', () => json({ code: 'unauthorized' }, 401)],
    ['is challenged by its firewall', () => new Response('<html>', { status: 429 })],
    ['answers with a page', () => new Response('<html>')],
    ['says something other than true or false', () => json({ allowed: 'true' })],
  ])('is unavailable, never allowed, when the app %s', async (_name, reply) => {
    app[APPS[2][1]] = reply;
    expect(await getDocsAccess('medoura')).toEqual({ state: 'unavailable' });
  });

  it.each<[string, Reply]>([
    ['errors', () => json({}, 500)],
    ['sends no id', () => json({ email: EMAIL })],
    ['is down', () => Promise.reject(new TypeError('fetch failed'))],
  ])('is unavailable when cofabri-api %s', async (_name, reply) => {
    account = reply;
    expect(await getDocsAccess('medoura')).toEqual({ state: 'unavailable' });
    expect(appCalls()).toHaveLength(0);
  });

  it('is unavailable with a setting missing', async () => {
    app[APPS[2][1]] = yes;
    vi.stubEnv('MEDOURA_DOCS_SPEC_SECRET', '');
    expect(await getDocsAccess('medoura')).toEqual({ state: 'unavailable' });
    vi.stubEnv('COFABRI_API_BASE_URL', '');
    expect(await getDocsAccess('praxis')).toEqual({ state: 'unavailable' });
  });
});
