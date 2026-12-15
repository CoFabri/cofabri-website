// src/lib/developer-portal/docs-access.ts
//
// Who may read the docs of a gated app (gated-apps.ts): a person with an active account in that app, and only that app's
// docs. The app itself decides, from its own live records, each time it is asked (its /api/v1/docs-access). There is no list
// to keep here. A CoFabri account alone is not enough.
//
// The person is the central account behind the CoFabri sign-in cookie. cofabri-api confirms the cookie on every request, and
// the app matches the account id, not just the email.
//
// Anything unexpected (no cookie, cofabri-api or the app down, a bad answer) means no access.
import { askAppForAccess, getGatedApp } from './gated-apps';
import { getDeveloperPortalAccessToken } from './session';

const TIMEOUT_MS = 8000;
/** A yes is reused this long, so someone deactivated loses the docs within it. A no is never kept. */
const YES_MS = 3 * 60_000;
/** Checks one account may cause per app and window. Each one costs the app a call to cofabri-api, which has its own limit. */
const CHECK_WINDOW_MS = 5 * 60_000;
const MAX_CHECKS = 10;
const MAX_ENTRIES = 1000;

const yesUntil = new Map<string, number>();
const checks = new Map<string, { since: number; count: number }>();

function put<T>(map: Map<string, T>, key: string, value: T): void {
  map.delete(key);
  if (map.size >= MAX_ENTRIES) map.delete(map.keys().next().value as string);
  map.set(key, value);
}

function mayCheck(key: string, now: number): boolean {
  const entry = checks.get(key);
  if (!entry || now - entry.since >= CHECK_WINDOW_MS) {
    put(checks, key, { since: now, count: 1 });
    return true;
  }
  entry.count += 1;
  return entry.count <= MAX_CHECKS;
}

/** For tests. */
export function resetDocsAccess(): void {
  yesUntil.clear();
  checks.clear();
}

export type DocsAccess =
  | { state: 'allowed' }
  | { state: 'signed-out' }
  | { state: 'no-account'; email: string }
  /** The sign-in or the account could not be checked just now. */
  | { state: 'unavailable' };

export async function getDocsAccess(appId: string): Promise<DocsAccess> {
  const app = getGatedApp(appId);
  if (!app) return { state: 'unavailable' };
  const token = await getDeveloperPortalAccessToken();
  if (!token) return { state: 'signed-out' };
  const baseUrl = process.env.COFABRI_API_BASE_URL;
  if (!baseUrl) return { state: 'unavailable' };

  try {
    const res = await fetch(`${baseUrl}/web/api/account`, {
      headers: { Cookie: `cofabri_session=${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status === 401) return { state: 'signed-out' };
    if (!res.ok) return { state: 'unavailable' };
    const { id, email } = (await res.json()) as { id?: unknown; email?: unknown };
    if (typeof id !== 'string' || typeof email !== 'string' || !id || !email) return { state: 'unavailable' };

    const key = `${app.origin} ${id}`;
    const now = Date.now();
    if ((yesUntil.get(key) ?? 0) > now) return { state: 'allowed' };
    if (!mayCheck(key, now)) return { state: 'unavailable' };
    if (!(await askAppForAccess(app, { accountId: id, email }))) return { state: 'no-account', email };
    put(yesUntil, key, now + YES_MS);
    return { state: 'allowed' };
  } catch (error) {
    console.error('Developer docs: the access check failed:', error instanceof Error ? error.message : 'unknown error');
    return { state: 'unavailable' };
  }
}
