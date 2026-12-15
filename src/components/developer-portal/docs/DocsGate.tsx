// src/components/developer-portal/docs/DocsGate.tsx
//
// What a person sees instead of a gated app's docs. Says nothing about the API itself.
import Link from 'next/link';
import type { DocsAccess } from '@/lib/developer-portal/docs-access';

const PRIMARY =
  'inline-flex items-center rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-accent-hover';
const SECONDARY =
  'inline-flex items-center rounded-lg border border-border-strong px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted';

export function DocsGate({
  appName,
  access,
  signInUrl,
}: {
  appName: string;
  access: Exclude<DocsAccess, { state: 'allowed' }>;
  signInUrl: string | null;
}) {
  const title = {
    'signed-out': `Sign In to Read the ${appName} API Docs`,
    'no-account': `You Need an Active ${appName} Account`,
    unavailable: 'We Could Not Check Your Access',
  }[access.state];

  return (
    <div className="mx-auto max-w-[640px] px-6 py-24 text-center">
      <Link href="/developers" className="text-sm font-medium text-accent-solid hover:text-accent-hover">
        ← All CoFabri APIs
      </Link>
      <h1 className="mt-6 text-[28px] font-semibold tracking-tight text-balance">{title}</h1>

      <div className="mt-3 space-y-3 [overflow-wrap:anywhere] text-[15px] leading-relaxed text-muted-foreground">
        {access.state === 'signed-out' ? (
          <>
            <p>
              The {appName} API docs are for people with an active {appName} account. Sign in with your CoFabri account, then
              choose Open Developer Portal to come back.
            </p>
            <p>No {appName} account? Ask your CoFabri contact for an invite.</p>
          </>
        ) : null}
        {access.state === 'no-account' ? (
          <p>
            You are signed in as {access.email}, which has no active {appName} account. Ask your CoFabri contact for an
            invite.
          </p>
        ) : null}
        {access.state === 'unavailable' ? <p>Please try again in a few minutes.</p> : null}
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        {access.state === 'signed-out' && signInUrl ? (
          <a href={signInUrl} className={PRIMARY}>
            Sign In
          </a>
        ) : null}
        <Link href="/contact" className={access.state === 'no-account' ? PRIMARY : SECONDARY}>
          Contact Us
        </Link>
      </div>
    </div>
  );
}
