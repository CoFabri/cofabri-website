'use client';

import { useState } from 'react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import Breadcrumbs from '@/components/marketing/Breadcrumbs';
import PageHero from '@/components/marketing/PageHero';
import { EmptyState } from '@/components/marketing/EmptyState';
import { filterPolicyGroups, groupMatchesApp, type PolicyGroup } from '@/lib/policy-groups';
import PolicyDocumentsSection from './PolicyDocumentsSection';

interface LegalDocumentsContentProps {
  policyGroups?: PolicyGroup[];
}

export default function LegalDocumentsContent({ policyGroups = [] }: LegalDocumentsContentProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const [app, setApp] = useState(searchParams?.get('app')?.trim() || '');
  const [searchInput, setSearchInput] = useState(searchParams?.get('search') || '');

  // An app with no published documents gets an empty page, never another app's documents.
  const appGroups = app ? policyGroups.filter((group) => groupMatchesApp(group, app)) : policyGroups;
  const hasMatches = filterPolicyGroups(appGroups, searchInput).length > 0;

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
        <button type="button" onClick={showAll} className="mt-8 text-[15px] font-semibold text-primary">
          Show All Documents
        </button>
      )}

      {hasMatches ? (
        <PolicyDocumentsSection groups={appGroups} search={searchInput} />
      ) : (
        <div className="mt-16">
          <EmptyState icon={<MagnifyingGlassIcon className="h-5 w-5" />} {...emptyState()} />
        </div>
      )}
    </div>
  );
}
