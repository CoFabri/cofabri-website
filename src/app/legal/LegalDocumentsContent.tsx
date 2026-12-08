'use client';

import { useState } from 'react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import Breadcrumbs from '@/components/marketing/Breadcrumbs';
import PageHero from '@/components/marketing/PageHero';
import { EmptyState } from '@/components/marketing/EmptyState';
import { groupMatchesApp } from '@/lib/policy-groups';
import { filterHubGroups, type HubGroup } from '@/lib/legal-hub';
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

  // An app with no published documents gets an empty page, never another app's documents.
  const appGroups = app ? policyGroups.filter((group) => groupMatchesApp(group, app)) : policyGroups;
  const hasMatches = filterHubGroups(appGroups, searchInput).length > 0;

  const updateURL = (newApp: string, newSearch: string) => {
    const params = new URLSearchParams();
    if (newApp) params.set('app', newApp);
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
    setSearchInput('');
    updateURL('', '');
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

      {app && appGroups.length > 0 && (
        <Button type="button" variant="outline" onClick={showAll} className="mt-8">
          Show All Documents
        </Button>
      )}

      {hasMatches && <PolicyDocumentsSection groups={appGroups} search={searchInput} />}

      {/* Retired once the CoFabri documents are live; until then nothing disappears from this page. */}
      {!cofabriLive && !app && (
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
