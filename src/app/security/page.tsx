import type { Metadata } from 'next';
import Breadcrumbs from '@/components/marketing/Breadcrumbs';
import {
  DO_ITEMS,
  DO_NOT_ITEMS,
  INTRO,
  MORE_LINKS,
  NOT_CLAIMED,
  NO_BOUNTY,
  PROTECT,
  REPORT_ITEMS,
  REPORT_NOTES,
  SECURITY_EMAIL,
} from './content';

const DESCRIPTION = 'How to report a security concern to CoFabri, the rules for reporting, and what we do and do not claim.';

export const metadata: Metadata = {
  title: 'Security',
  description: DESCRIPTION,
  openGraph: {
    title: 'Security | CoFabri',
    description: DESCRIPTION,
    url: 'https://cofabri.com/security',
    images: [
      {
        url: 'https://files.cofabri.com/logos/cofabri/cofabri-og-image.png',
        width: 1200,
        height: 630,
        alt: 'CoFabri',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Security | CoFabri',
    description: DESCRIPTION,
    images: ['https://files.cofabri.com/logos/cofabri/cofabri-og-image.png'],
  },
  alternates: { canonical: 'https://cofabri.com/security' },
  // Reference page, like /legal and /status: reachable, not indexed.
  robots: { index: false, follow: true },
};

const H2 = 'm-0 text-[24px] font-semibold tracking-[-0.01em] text-foreground';
const P = 'mt-4 text-[17px] leading-[1.7] text-ink-muted';
const UL = 'm-0 mt-4 list-disc space-y-2 pl-6 text-[17px] leading-[1.7] text-ink-muted';

export default function SecurityPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-[1200px] px-6 pt-9 pb-24 sm:px-10">
        <div className="mb-14">
          <Breadcrumbs items={[{ name: 'Security', href: '/security' }]} />
        </div>

        <h1 className="m-0 text-[32px] font-semibold leading-[1.15] tracking-[-0.02em] text-foreground sm:text-[44px]">
          Security
        </h1>
        <p className="mt-6 max-w-[720px] text-[17px] leading-[1.7] text-ink-muted">{INTRO}</p>

        <div className="max-w-[720px] [&>section]:mt-14">
          <section>
            <h2 className={H2}>Report a Security Concern</h2>
            <p className={P}>
              Email{' '}
              <a
                href={`mailto:${SECURITY_EMAIL}`}
                className="break-all font-semibold text-foreground underline underline-offset-4 hover:no-underline"
              >
                {SECURITY_EMAIL}
              </a>
              . Please include:
            </p>
            <ul className={UL}>
              {REPORT_ITEMS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            {REPORT_NOTES.map((note) => (
              <p key={note} className={P}>
                {note}
              </p>
            ))}
          </section>

          <section>
            <h2 className={H2}>Please Do</h2>
            <ul className={UL}>
              {DO_ITEMS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className={H2}>Please Do Not</h2>
            <ul className={UL}>
              {DO_NOT_ITEMS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className={H2}>No Bug Bounty</h2>
            <p className={P}>{NO_BOUNTY}</p>
          </section>

          <section>
            <h2 className={H2}>How We Protect Data</h2>
            <p className={P}>{PROTECT}</p>
          </section>

          <section>
            <h2 className={H2}>What We Do Not Claim</h2>
            <p className={P}>{NOT_CLAIMED}</p>
          </section>

          <section>
            <h2 className={H2}>More</h2>
            <nav aria-label="More" className="mt-5 flex flex-wrap gap-2">
              {MORE_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
                >
                  {link.name}
                </a>
              ))}
            </nav>
          </section>
        </div>
      </div>
    </div>
  );
}
