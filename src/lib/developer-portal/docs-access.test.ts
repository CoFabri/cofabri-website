import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const cookie = vi.hoisted(() => ({ value: null as string | null }));
vi.mock('./session', () => ({ getDeveloperPortalAccessToken: async () => cookie.value }));

import { getDocsAccess, isApprovedAccount } from './docs-access';

const ID = '3f1c0c9e-5a3b-4a4e-9a52-1b7f3c0d2a10';
const OTHER = '11111111-2222-4333-8444-555555555555';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** Answers the two cofabri-api calls the check makes. */
function api({ account, staff }: { account: () => Response | Promise<Response>; staff?: () => Response | Promise<Response> }) {
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    void init;
    if (url === 'https://api.test/web/api/account') return account();
    if (url.startsWith('https://api.test/v1/staff-access/cofabri-website?')) return (staff ?? (() => json({ data: { hasAccess: false } })))();
    throw new Error(`unexpected call: ${url}`);
  });
  vi.stubGlobal('fetch', f);
  return f;
}
const signedIn = () => json({ success: true, id: ID, email: 'dana@example.com' });

beforeEach(() => {
  cookie.value = 'session-cookie';
  vi.stubEnv('COFABRI_API_BASE_URL', 'https://api.test');
  vi.stubEnv('COFABRI_API_KEY', 'site-key');
  vi.stubEnv('DEVELOPER_DOCS_APPROVED_ACCOUNTS', '');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('isApprovedAccount', () => {
  it('matches a whole account id, for every app or for the named one', () => {
    expect(isApprovedAccount(` ${OTHER} , ${ID.toUpperCase()} `, ID, 'praxis')).toBe(true);
    expect(isApprovedAccount(`${ID}:rx-bridge`, ID, 'rx-bridge')).toBe(true);
    expect(isApprovedAccount(`${ID}:rx-bridge`, ID, 'praxis')).toBe(false);
  });

  it('matches nothing for an empty list, a partial id, a wildcard or an id that is not a uuid', () => {
    for (const list of [undefined, '', ',', ID.slice(0, 8), '*', `${OTHER}`]) expect(isApprovedAccount(list, ID, 'praxis')).toBe(false);
    expect(isApprovedAccount('', '', 'praxis')).toBe(false);
    expect(isApprovedAccount('dana', 'dana', 'praxis')).toBe(false);
  });
});

describe('getDocsAccess', () => {
  it('is signed-out with no cookie, and asks nobody', async () => {
    cookie.value = null;
    const f = api({ account: signedIn });
    expect(await getDocsAccess('praxis')).toEqual({ state: 'signed-out' });
    expect(f).not.toHaveBeenCalled();
  });

  it('is signed-out when cofabri-api rejects the cookie', async () => {
    api({ account: () => json({}, 401) });
    expect(await getDocsAccess('praxis')).toEqual({ state: 'signed-out' });
  });

  it('a central account alone is not approved', async () => {
    api({ account: signedIn });
    expect(await getDocsAccess('praxis')).toEqual({ state: 'not-approved', email: 'dana@example.com', accountId: ID });
  });

  it('approves a listed account without the staff check', async () => {
    vi.stubEnv('DEVELOPER_DOCS_APPROVED_ACCOUNTS', `${ID}:praxis`);
    const f = api({ account: signedIn });
    expect(await getDocsAccess('praxis')).toEqual({ state: 'approved' });
    expect(f).toHaveBeenCalledTimes(1);
    expect((await getDocsAccess('medoura')).state).toBe('not-approved');
  });

  it('never approves by email in the list', async () => {
    vi.stubEnv('DEVELOPER_DOCS_APPROVED_ACCOUNTS', 'dana@example.com');
    api({ account: signedIn });
    expect((await getDocsAccess('praxis')).state).toBe('not-approved');
  });

  it('approves staff with an active grant, using the site key and no cache', async () => {
    const f = api({ account: signedIn, staff: () => json({ data: { hasAccess: true } }) });
    expect(await getDocsAccess('praxis')).toEqual({ state: 'approved' });
    const [url, init] = f.mock.calls[1];
    expect(url).toContain('email=dana%40example.com');
    expect(url).toContain('scope=identity');
    expect(init).toMatchObject({ cache: 'no-store', headers: { Authorization: 'Bearer site-key' } });
  });

  it.each([
    ['403', () => json({}, 403)],
    ['500', () => json({}, 500)],
    ['a truthy answer that is not true', () => json({ data: { hasAccess: 'yes' } })],
    ['an empty answer', () => json({})],
    ['a page that is not JSON', () => new Response('<html>')],
    ['a network error', () => Promise.reject(new TypeError('fetch failed'))],
  ])('fails closed when the staff check gives %s', async (_name, staff) => {
    api({ account: signedIn, staff });
    expect((await getDocsAccess('praxis')).state).toBe('not-approved');
  });

  it.each([
    ['500', () => json({}, 500)],
    ['no id', () => json({ email: 'dana@example.com' })],
    ['a page that is not JSON', () => new Response('<html>')],
    ['a network error', () => Promise.reject(new TypeError('fetch failed'))],
  ])('is unavailable, never approved, when the account check gives %s', async (_name, account) => {
    api({ account, staff: () => json({ data: { hasAccess: true } }) });
    expect(await getDocsAccess('praxis')).toEqual({ state: 'unavailable' });
  });

  it('is unavailable when cofabri-api is not configured', async () => {
    vi.stubEnv('COFABRI_API_BASE_URL', '');
    api({ account: signedIn });
    expect(await getDocsAccess('praxis')).toEqual({ state: 'unavailable' });
  });
});
