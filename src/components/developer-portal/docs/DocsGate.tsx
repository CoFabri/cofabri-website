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
  access: Exclude<DocsAccess, { state: 'approved' }>;
  signInUrl: string | null;
}) {
  const title = {
    'signed-out': `Sign In to Read the ${appName} API Docs`,
    'not-approved': `Your Account Is Not Approved for the ${appName} API Docs`,
    unavailable: 'We Could Not Check Your Sign-In',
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
            <p>These docs are for approved developers. Sign in with your CoFabri account, then choose Open Developer Portal to come back.</p>
            <p>Need access? Contact us and tell us who you are and what you are building.</p>
          </>
        ) : null}
        {access.state === 'not-approved' ? (
          <>
            <p>You are signed in as {access.email}. To ask for access, contact us and include your account ID:</p>
            <p className="font-mono text-[13px] text-foreground">{access.accountId}</p>
          </>
        ) : null}
        {access.state === 'unavailable' ? <p>Please try again in a few minutes.</p> : null}
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        {access.state === 'signed-out' && signInUrl ? (
          <a href={signInUrl} className={PRIMARY}>
            Sign In
          </a>
        ) : null}
        <Link href="/contact" className={access.state === 'not-approved' ? PRIMARY : SECONDARY}>
          {access.state === 'unavailable' ? 'Contact Us' : 'Ask for Access'}
        </Link>
      </div>
    </div>
  );
}
