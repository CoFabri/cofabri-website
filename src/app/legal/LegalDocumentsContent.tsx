'use client';

import { useState } from 'react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import Breadcrumbs from '@/components/marketing/Breadcrumbs';
import PageHero from '@/components/marketing/PageHero';
import { EmptyState } from '@/components/marketing/EmptyState';
import { groupMatchesApp } from '@/lib/policy-groups';
import { filterPillClasses } from '@/lib/filter-pill';
import {
  filterHubByKind,
  filterHubGroups,
  isHubDocKind,
  KIND_LABELS,
  kindsPresent,
  type HubDocKind,
  type HubGroup,
} from '@/lib/legal-hub';
import PolicyDocumentsSection from './PolicyDocumentsSection';
import OtherDocumentsSection from './OtherDocumentsSection';
import { Button } from '@/components/ui/button';

interface LegalDocumentsContentProps {
  /** The CoFabri group first (when its documents are published), then one group per product. */
  groups?: HubGroup[];
  /** True once a CoFabri document is published. Until then the old "Other Documents" list is still shown. */
  cofabriLive?: boolean;
}

export default function LegalDocumentsContent({ groups: policyGroups = [], cofabriLive = false }: LegalDocumentsContentProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const [app, setApp] = useState(searchParams?.get('app')?.trim() || '');
  const [searchInput, setSearchInput] = useState(searchParams?.get('search') || '');
  const typeParam = searchParams?.get('type')?.trim().toLowerCase() || '';
  // An unknown ?type= is ignored, so an old link never lands on an empty page.
  const [kind, setKind] = useState<HubDocKind | ''>(isHubDocKind(typeParam) ? typeParam : '');

  // An app with no published documents gets an empty page, never another app's documents.
  const appGroups = app ? policyGroups.filter((group) => groupMatchesApp(group, app)) : policyGroups;
  const shownGroups = filterHubByKind(appGroups, kind);
  const hasMatches = filterHubGroups(shownGroups, searchInput).length > 0;

  const updateURL = (newApp: string, newSearch: string, newKind: HubDocKind | '' = kind) => {
    const params = new URLSearchParams();
    if (newApp) params.set('app', newApp);
    if (newKind) params.set('type', newKind);
    if (newSearch) params.set('search', newSearch);
    const queryString = params.toString();
    router.push(queryString ? `${pathname || ''}?${queryString}` : pathname || '');
  };

  const handleSearchChange = (search: string) => {
    setSearchInput(search);
    updateURL(app, search);
  };

  const showAll = () => {
    setApp('');
    setKind('');
    setSearchInput('');
    updateURL('', '', '');
  };

  const handleAppChange = (next: string) => {
    setApp(next);
    updateURL(next, searchInput);
  };

  const handleKindChange = (next: HubDocKind | '') => {
    setKind(next);
    updateURL(app, searchInput, next);
  };

  const emptyState = () => {
    if (app && appGroups.length === 0) {
      return {
        title: `No documents published for ${app.slice(0, 40)} yet`,
        description: 'You can browse the documents for other apps.',
        action: { label: 'Show All Documents', onClick: showAll },
      };
    }
    if (policyGroups.length === 0) {
      return { title: 'Documents are not available right now', description: 'Please try again in a few minutes.' };
    }
    return {
      title: 'No documents match',
      description: 'Try a different search term.',
      action: { label: 'Show All Documents', onClick: showAll },
    };
  };

  return (
    <div className="mx-auto max-w-[1200px] px-6 pt-9 pb-24 sm:px-10">
      <div className="mb-14">
        <Breadcrumbs items={[{ name: 'Legal', href: '/legal' }]} />
      </div>

      <PageHero
        eyebrow="Legal"
        title="The paperwork."
        subtitle="Terms, privacy, and processing agreements for every app. Current versions only."
        right={
          <div className="relative w-full sm:w-[400px]">
            <MagnifyingGlassIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-faint" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search documents"
              className="h-14 w-full rounded-[10px] border border-border-strong bg-background pl-12 pr-4 text-[17px] text-foreground placeholder:text-ink-faint focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/20"
            />
          </div>
        }
      />

      {policyGroups.length > 0 && (
        <div className="mt-10 flex flex-col gap-4 border-b border-border pb-8">
          <div className="flex flex-wrap items-center gap-4">
            <span className="w-14 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-faint">App</span>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => handleAppChange('')} className={filterPillClasses(!app)}>
                All apps
              </button>
              {policyGroups.map((group) => (
                <button
                  key={group.appId}
                  type="button"
                  onClick={() => handleAppChange(group.appName)}
                  className={filterPillClasses(!!app && groupMatchesApp(group, app))}
                >
                  {group.appName}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <span className="w-14 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-faint">Type</span>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => handleKindChange('')} className={filterPillClasses(!kind)}>
                All types
              </button>
              {kindsPresent(policyGroups).map((k) => (
                <button key={k} type="button" onClick={() => handleKindChange(k)} className={filterPillClasses(kind === k)}>
                  {KIND_LABELS[k]}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {(app || kind) && appGroups.length > 0 && (
        <Button type="button" variant="outline" onClick={showAll} className="mt-8">
          Show All Documents
        </Button>
      )}

      {hasMatches && <PolicyDocumentsSection groups={shownGroups} search={searchInput} />}

      {/* Retired once the CoFabri documents are live; until then nothing disappears from this page. */}
      {!cofabriLive && !app && !kind && (
        <OtherDocumentsSection search={searchInput} hasHubMatches={hasMatches} onClearFilters={showAll} />
      )}

      {!hasMatches && (cofabriLive || app) && (
        <div className="mt-16">
          <EmptyState icon={<MagnifyingGlassIcon className="h-5 w-5" />} {...emptyState()} />
        </div>
      )}
    </div>
  );
}
