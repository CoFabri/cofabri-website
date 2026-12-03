import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { groupPoliciesByApp } from '@/lib/policy-groups';
import LegalDocumentsContent from './LegalDocumentsContent';

let query = '';
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(query),
  useRouter: () => ({ push: () => {} }),
  usePathname: () => '/legal',
}));

const groups = groupPoliciesByApp(
  [
    { slug: 'tradecraft-terms-of-use', title: 'Terms Of Use', policyType: 'legal', apps: ['tradecraft'], versionNumber: 2 },
    { slug: 'luxier-terms-of-use', title: 'Terms Of Use', policyType: 'legal', apps: ['luxier'], versionNumber: 1 },
  ],
  { tradecraft: 'Tradecraft', luxier: 'Luxier' },
);

const render = () => renderToStaticMarkup(<LegalDocumentsContent policyGroups={groups} />);

describe('LegalDocumentsContent', () => {
  beforeEach(() => {
    query = '';
  });

  it('lists only linked documents: no unlinked list and no type filter', () => {
    const html = render();
    expect(html).toContain('href="/legal/tradecraft-terms-of-use"');
    expect(html).toContain('href="/legal/luxier-terms-of-use"');
    expect(html).not.toContain('Other Documents');
    expect(html).not.toContain('All types');
  });

  it.each(['app=Tradecraft', 'app=tradecraft'])('?%s shows only that app', (q) => {
    query = q;
    const html = render();
    expect(html).toContain('href="/legal/tradecraft-terms-of-use"');
    expect(html).not.toContain('href="/legal/luxier-terms-of-use"');
    expect(html).toContain('Show All Documents');
  });

  it('never shows another app\'s documents for an app with none', () => {
    query = 'app=Praxis';
    const html = render();
    expect(html).not.toContain('href="/legal/');
    expect(html).toContain('No documents published for Praxis yet');
    expect(html).toContain('Show All Documents');
  });

  it('?type= no longer hides the documents', () => {
    query = 'type=T%26C';
    expect(render()).toContain('href="/legal/tradecraft-terms-of-use"');
  });

  it('a search with no match says so', () => {
    query = 'search=BAA';
    expect(render()).toContain('No documents match');
  });

  it('says so when there are no documents at all', () => {
    expect(renderToStaticMarkup(<LegalDocumentsContent policyGroups={[]} />)).toContain('Documents are not available right now');
  });
});
