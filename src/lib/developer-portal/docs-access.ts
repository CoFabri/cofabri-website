// src/lib/developer-portal/docs-access.ts
//
// Who may read the docs of a gated app (gated-apps.ts). Being signed in is not enough. A signed-in person is approved when
// either is true:
//
// 1. CoFabri staff: they hold an active Platform Admin grant for the "cofabri-website" app in CoFabri Core, and are still
//    active in HR. This is the list other apps already use, read through cofabri-api's /v1/staff-access.
// 2. Outside developers: their CoFabri account ID is in DEVELOPER_DOCS_APPROVED_ACCOUNTS, a comma-separated list.
//    `<account id>` opens all gated docs; `<account id>:rx-bridge` opens one app (repeat the entry for more).
//    It lists account IDs, not emails, because an account's email is not always proven to belong to the person.
//
// Anything unexpected (no cookie, cofabri-api down, a bad answer) means no access.
import { getDeveloperPortalAccessToken } from './session';

const STAFF_GRANT_APP_ID = 'cofabri-website';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TIMEOUT_MS = 8000;

export type DocsAccess =
  | { state: 'approved' }
  | { state: 'signed-out' }
  | { state: 'not-approved'; email: string; accountId: string }
  /** The sign-in could not be checked just now. */
  | { state: 'unavailable' };

export function isApprovedAccount(list: string | undefined, accountId: string, appId: string): boolean {
  const id = accountId.toLowerCase();
  if (!UUID.test(id)) return false;
  return (list ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .some((entry) => entry === id || entry === `${id}:${appId.toLowerCase()}`);
}

async function isStaff(baseUrl: string, email: string): Promise<boolean> {
  const key = process.env.COFABRI_API_KEY;
  if (!key) return false;
  try {
    const query = new URLSearchParams({ email, scope: 'identity' });
    const res = await fetch(`${baseUrl}/v1/staff-access/${STAFF_GRANT_APP_ID}?${query}`, {
      headers: { Authorization: `Bearer ${key}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      // 403 here usually means the website's key lacks the 'staff-access' scope.
      console.error(`Developer docs: the staff check answered ${res.status}`);
      return false;
    }
    const body = (await res.json()) as { data?: { hasAccess?: unknown } };
    return body.data?.hasAccess === true;
  } catch (error) {
    console.error('Developer docs: the staff check failed:', error instanceof Error ? error.message : 'unknown error');
    return false;
  }
}

export async function getDocsAccess(appId: string): Promise<DocsAccess> {
  const token = await getDeveloperPortalAccessToken();
  if (!token) return { state: 'signed-out' };
  const baseUrl = process.env.COFABRI_API_BASE_URL;
  if (!baseUrl) return { state: 'unavailable' };

  let accountId: string;
  let email: string;
  try {
    const res = await fetch(`${baseUrl}/web/api/account`, {
      headers: { Cookie: `cofabri_session=${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status === 401) return { state: 'signed-out' };
    if (!res.ok) return { state: 'unavailable' };
    const body = (await res.json()) as { id?: unknown; email?: unknown };
    if (typeof body.id !== 'string' || typeof body.email !== 'string' || !body.id || !body.email) return { state: 'unavailable' };
    accountId = body.id;
    email = body.email;
  } catch {
    return { state: 'unavailable' };
  }

  if (isApprovedAccount(process.env.DEVELOPER_DOCS_APPROVED_ACCOUNTS, accountId, appId)) return { state: 'approved' };
  if (await isStaff(baseUrl, email)) return { state: 'approved' };
  return { state: 'not-approved', email, accountId };
}
