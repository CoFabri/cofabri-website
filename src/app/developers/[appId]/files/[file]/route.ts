// GET /developers/<app>/files/<openapi.json | llms.txt | api-types.ts>
//
// Downloads for people with an active account in a gated app. The app's own copy only answers this server, so this is the one place
// they can get it. Apps with public docs have no files here; their spec is at the app's own address.
import { NextResponse } from 'next/server';
import { getDocsAccess } from '@/lib/developer-portal/docs-access';
import { gatedFilePath, getGatedApp, readGatedFile } from '@/lib/developer-portal/gated-apps';
import { sanitizePublicSpec } from '@/lib/developer-portal/spec-audit';
import type { OpenApiDocument } from '@/lib/developer-portal/openapi-types';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };
const say = (message: string, status: number) =>
  new NextResponse(message, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...NO_STORE } });

export async function GET(_request: Request, { params }: { params: Promise<{ appId: string; file: string }> }) {
  const { appId, file } = await params;
  const app = getGatedApp(appId);
  if (!app) return say('Not found.', 404);

  const access = await getDocsAccess(appId);
  if (access.state === 'signed-out') return say('Sign in to read this file.', 401);
  if (access.state === 'unavailable') return say('We could not check your access. Try again in a few minutes.', 503);
  if (access.state !== 'allowed') return say('You need an active account in this app to read this file.', 403);

  const path = gatedFilePath(app, file);
  if (!path) return say('Not found.', 404);
  try {
    const text = await readGatedFile(app, path);
    if (file === 'openapi.json') {
      return NextResponse.json(sanitizePublicSpec(JSON.parse(text) as OpenApiDocument), { headers: NO_STORE });
    }
    return say(text, 200);
  } catch (error) {
    console.error('Developer docs file failed:', error instanceof Error ? error.message : 'unknown error');
    return say('This file is not available right now. Try again in a few minutes.', 502);
  }
}
