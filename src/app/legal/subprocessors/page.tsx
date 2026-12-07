import type { Metadata } from 'next';
import { getSubprocessors } from '@/lib/api-client';
import Breadcrumbs from '@/components/marketing/Breadcrumbs';
import { groupSubprocessors } from './groups';

export const dynamic = 'force-dynamic';

const PAGE_NOTE =
  "Our vendors may use their own subprocessors. We do not maintain their lists. Please check each vendor's own subprocessor list.";

export const metadata: Metadata = {
  title: 'Subprocessors | Legal',
  description: 'The outside companies that can handle customer data for CoFabri products, and what each one does.',
  alternates: { canonical: 'https://cofabri.com/legal/subprocessors' },
  robots: { index: false, follow: true },
};

function formatLongDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export default async function SubprocessorsPage() {
  const list = await getSubprocessors();
  const groups = list ? groupSubprocessors(list.vendors) : [];

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-[1200px] px-6 pt-9 pb-24 sm:px-10">
        <div className="mb-14">
          <Breadcrumbs
            items={[
              { name: 'Legal', href: '/legal' },
              { name: 'Subprocessors', href: '/legal/subprocessors' },
            ]}
          />
        </div>

        <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-faint">Legal</span>
        <h1 className="m-0 mt-5 text-[32px] font-semibold leading-[1.15] tracking-[-0.02em] text-foreground sm:text-[44px]">
          Subprocessors
        </h1>
        <p className="mt-6 max-w-[720px] text-[17px] leading-[1.7] text-ink-muted">
          These are the outside companies that can handle customer data for CoFabri products. {PAGE_NOTE}
        </p>

        {!list ? (
          <p className="mt-14 text-[17px] leading-[1.7] text-ink-muted">This list is not available right now.</p>
        ) : (
          <>
            <dl className="mt-10 w-full max-w-[420px] overflow-hidden rounded-xl border border-border">
              <div className="flex items-center justify-between gap-6 px-5 py-[15px]">
                <dt className="text-sm text-ink-faint">Last Updated</dt>
                <dd className="m-0 text-right font-mono text-[13px] text-ink-body">{formatLongDate(list.publishedAt)}</dd>
              </div>
            </dl>

            <nav aria-label="Products" className="mt-10 flex flex-wrap gap-2">
              {groups.map((g) => (
                <a
                  key={g.key}
                  href={`#${g.key}`}
                  className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
                >
                  {g.title}
                </a>
              ))}
            </nav>

            {groups.map((g) => (
              <section key={g.key} id={g.key} className="mt-14 scroll-mt-24">
                <h2 className="m-0 text-[24px] font-semibold tracking-[-0.01em] text-foreground">{g.title}</h2>
                <div className="mt-5 overflow-x-auto rounded-xl border border-border">
                  <table className="w-full border-collapse text-left text-[15px]">
                    <thead>
                      <tr className="border-b border-border text-sm text-ink-faint">
                        <th className="px-5 py-3 font-medium">Company</th>
                        <th className="px-5 py-3 font-medium">What It Does</th>
                        <th className="px-5 py-3 font-medium">Its Own Subprocessors</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.vendors.map(({ vendor, note }) => (
                        <tr key={vendor.id} className="border-b border-border align-top last:border-b-0">
                          <td className="px-5 py-4 font-medium text-foreground">
                            {vendor.name}
                            {vendor.legalName ? (
                              <span className="block text-sm font-normal text-ink-faint">{vendor.legalName}</span>
                            ) : null}
                          </td>
                          <td className="px-5 py-4 text-ink-body">
                            {vendor.purpose}
                            {note ? <span className="block text-sm text-ink-faint">{note}</span> : null}
                          </td>
                          <td className="px-5 py-4">
                            {vendor.listUrl ? (
                              <a
                                href={vendor.listUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-block rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted"
                              >
                                View List
                              </a>
                            ) : (
                              <span className="text-sm text-ink-faint">Not available</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}

            {list.earlierVersions.length > 0 ? (
              <section className="mt-16 max-w-[720px] border-t border-border pt-10">
                <h2 className="m-0 text-[24px] font-semibold tracking-[-0.01em] text-foreground">Earlier Versions</h2>
                <ul className="m-0 mt-5 list-none space-y-3 p-0">
                  {list.earlierVersions.map((v) => (
                    <li key={v.versionNumber} className="text-[15px] leading-[1.6] text-ink-body">
                      <span className="font-mono text-[13px] text-ink-faint">{formatLongDate(v.publishedAt)}</span>
                      <span className="block">{v.summary}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
