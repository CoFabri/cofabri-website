// src/lib/developer-portal/gated-apps.ts
//
// Apps whose API docs need sign-in by a person with an active account in that app (see docs-access.ts). Their spec files are closed to the public
// too: each app only answers this server, which sends the app's own secret. The origins are fixed here, not read from the
// Core record, so a changed record can never send a secret to another host.
import { unstable_cache } from 'next/cache';

export interface GatedApp {
  origin: string;
  /**
   * Files a person with access may read, by the name shown here -> where the app serves them. All under /api/v1/: the apps'
   * firewalls let servers through there, and may challenge them elsewhere (Medoura answers /openapi.json with a 429).
   */
  files: { 'openapi.json': string; 'llms.txt'?: string; 'api-types.ts'?: string };
  /** Name of the environment variable holding the secret shared with that app. */
  secretEnv: string;
}

const GATED_APPS: Record<string, GatedApp> = {
  'rx-bridge': {
    origin: 'https://rx-bridge.com',
    files: { 'openapi.json': '/api/v1/openapi.json', 'llms.txt': '/api/v1/llms.txt', 'api-types.ts': '/api/v1/api-types.ts' },
    secretEnv: 'RX_BRIDGE_DOCS_SPEC_SECRET',
  },
  praxis: {
    origin: 'https://praxisnp.co',
    files: { 'openapi.json': '/api/v1/openapi.json' },
    secretEnv: 'PRAXIS_DOCS_SPEC_SECRET',
  },
  medoura: {
    origin: 'https://medoura.co',
    files: { 'openapi.json': '/api/v1/openapi.json' },
    secretEnv: 'MEDOURA_DOCS_SPEC_SECRET',
  },
};

export function getGatedApp(appId: string): GatedApp | null {
  const key = appId.trim().toLowerCase();
  return Object.hasOwn(GATED_APPS, key) ? GATED_APPS[key] : null;
}

export function isGatedApp(appId: string): boolean {
  return getGatedApp(appId) !== null;
}

export function gatedFilePath(app: GatedApp, file: string): string | null {
  return Object.hasOwn(app.files, file) ? (app.files[file as keyof GatedApp['files']] ?? null) : null;
}

/**
 * Asks the app whether this central account is an active account there. Uses the app's docs secret. Throws unless the app
 * gives a clear yes or no. The person goes in the body, never in the address.
 */
export async function askAppForAccess(app: GatedApp, person: { accountId: string; email: string }): Promise<boolean> {
  const secret = process.env[app.secretEnv];
  if (!secret) throw new Error(`${app.secretEnv} is not set`);
  const res = await fetch(`${app.origin}/api/v1/docs-access`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(person),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`${app.origin}/api/v1/docs-access answered ${res.status}`);
  const { allowed } = (await res.json()) as { allowed?: unknown };
  if (typeof allowed !== 'boolean') throw new Error(`${app.origin}/api/v1/docs-access sent an unexpected answer`);
  return allowed;
}

async function readFromApp(app: GatedApp, path: string): Promise<string> {
  const secret = process.env[app.secretEnv];
  if (!secret) throw new Error(`${app.secretEnv} is not set`);
  const res = await fetch(`${app.origin}${path}`, {
    headers: { Authorization: `Bearer ${secret}` },
    cache: 'no-store',
    // The secret must never follow a redirect to another host.
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`${app.origin}${path} answered ${res.status}`);
  const text = await res.text();
  // A bot check or error page can answer 200 with HTML. Throwing keeps it from being saved over a good copy.
  if (path.endsWith('.json')) {
    const spec = JSON.parse(text) as { paths?: unknown } | null;
    if (!spec || typeof spec !== 'object' || !spec.paths) throw new Error(`${app.origin}${path} is not an OpenAPI document`);
  } else if (!text.trim() || /^\s*<(?:!doctype|html)/i.test(text)) {
    throw new Error(`${app.origin}${path} did not answer with the file`);
  }
  return text;
}

/**
 * One of a gated app's files, as text. Call only after getDocsAccess() said 'allowed'.
 *
 * Kept for 5 minutes in this server's own data cache, which no visitor can reach. Only a good answer is ever saved: when a
 * later read fails (the app is down, its firewall challenges us, the secret is wrong), the last good copy stays in use.
 * Throws only when there is no good copy yet.
 */
export function readGatedFile(app: GatedApp, path: string): Promise<string> {
  return unstable_cache(() => readFromApp(app, path), ['developer-docs-file', app.origin, path], { revalidate: 300 })();
}
