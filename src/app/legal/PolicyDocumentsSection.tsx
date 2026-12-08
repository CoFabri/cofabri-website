import Image from 'next/image';
import Link from 'next/link';
import { DocumentTextIcon } from '@heroicons/react/24/outline';
import { Button } from '@/components/ui/button';
import { pickReadableTextColor } from '@/lib/app-display';
import { filterHubGroups, type HubDoc, type HubGroup } from '@/lib/legal-hub';

export function formatPolicyDate(dateString?: string): string {
  if (!dateString) return '';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

const HEX = /^#[0-9a-fA-F]{6}$/;

/** The app's mark on its brand colour; the first letter when the app has no mark. */
function AppMark({ group }: { group: HubGroup }) {
  const color = group.primaryColor && HEX.test(group.primaryColor) ? group.primaryColor : undefined;
  return (
    <span
      data-testid="app-mark"
      className="relative flex h-10 w-10 flex-shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-border bg-muted p-1.5 text-base font-semibold text-foreground"
      style={color ? { backgroundColor: color, color: pickReadableTextColor(color) } : undefined}
    >
      {group.faviconUrl ? (
        <Image
          src={group.faviconUrl}
          alt=""
          fill
          sizes="40px"
          className="object-contain p-1.5"
          unoptimized={process.env.NODE_ENV === 'development'}
        />
      ) : (
        group.appName.charAt(0).toUpperCase()
      )}
    </span>
  );
}

function DocumentCard({ group, doc }: { group: HubGroup; doc: HubDoc }) {
  const date = formatPolicyDate(doc.publishedAt);
  const button = (
    <Button asChild size="sm">
      {doc.external ? (
        <a href={doc.href} target="_blank" rel="noopener noreferrer">
          Read Document
        </a>
      ) : (
        <Link href={doc.href}>Read Document</Link>
      )}
    </Button>
  );
  return (
    <div className="flex flex-col rounded-xl border border-border p-6 text-foreground">
      <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-faint">
        <DocumentTextIcon className="h-3.5 w-3.5" />
        {doc.shared ? 'Shared CoFabri Document' : group.appName}
      </span>
      <h4 className="m-0 mt-4 text-lg font-semibold leading-[1.35] tracking-[-0.015em] text-foreground">{doc.title}</h4>
      <div className="mt-4 flex flex-1 flex-col gap-2">
        {doc.versionNumber !== undefined && (
          <div className="flex justify-between text-sm">
            <span className="text-ink-faint">Version</span>
            <span className="font-mono text-ink-body">{doc.versionNumber}</span>
          </div>
        )}
        {date && (
          <div className="flex justify-between text-sm">
            <span className="text-ink-faint">Last Updated</span>
            <span className="font-mono text-ink-body">{date}</span>
          </div>
        )}
      </div>
      <div className="mt-5 border-t border-border pt-4">{button}</div>
    </div>
  );
}

interface PolicyDocumentsSectionProps {
  /** The CoFabri group first (when published), then one group per product. */
  groups: HubGroup[];
  search: string;
}

export default function PolicyDocumentsSection({ groups, search }: PolicyDocumentsSectionProps) {
  const visibleGroups = filterHubGroups(groups, search);
  if (visibleGroups.length === 0) return null;

  return (
    <section className="mt-10" aria-labelledby="legal-documents-heading">
      <h2
        id="legal-documents-heading"
        className="m-0 text-[28px] font-semibold leading-[1.15] tracking-[-0.02em] text-foreground"
      >
        Documents
      </h2>
      {visibleGroups.map((group) => (
        <div key={group.appId} className="mt-10" data-group={group.appId}>
          <div className="flex items-center gap-3.5">
            {group.appId !== 'cofabri' && <AppMark group={group} />}
            <h3 className="m-0 text-[22px] font-semibold tracking-[-0.015em] text-foreground">{group.appName}</h3>
          </div>
          {group.appId === 'cofabri' && (
            <p className="mt-2 text-[15px] text-ink-muted">
              These apply to cofabri.com, CoFabri accounts and central sign-in.
            </p>
          )}
          <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {group.documents.map((doc) => (
              <DocumentCard key={`${group.appId}-${doc.id}`} group={group} doc={doc} />
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
