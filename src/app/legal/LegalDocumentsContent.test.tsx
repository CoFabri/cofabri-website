import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildHubLayout } from '@/lib/legal-hub';
import LegalDocumentsContent from './LegalDocumentsContent';

let query = '';
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(query),
  useRouter: () => ({ push: () => {} }),
  usePathname: () => '/legal',
}));

vi.mock('./OtherDocumentsSection', () => ({ default: () => <p>OLD-LIST-MARKER</p> }));

const policies = [
  { slug: 'tradecraft-terms-of-use', title: 'Terms Of Use', policyType: 'legal', apps: ['tradecraft'], versionNumber: 2 },
  { slug: 'luxier-terms-of-use', title: 'Terms Of Use', policyType: 'legal', apps: ['luxier'], versionNumber: 1 },
];
const apps = [
  { id: 'tradecraft', name: 'Tradecraft', status: 'Live' },
  { id: 'luxier', name: 'Luxier', status: 'Live' },
];
const hub = (extra: typeof policies = []) => {
  const layout = buildHubLayout({ policies: [...policies, ...extra], apps, subprocessorsPublished: false });
  return { groups: layout.cofabri ? [layout.cofabri, ...layout.groups] : layout.groups, cofabriLive: layout.cofabriLive };
};
const cofabriDoc = { slug: 'cofabri-privacy-notice', title: 'CoFabri Privacy Notice', policyType: 'legal', apps: ['cofabri'], versionNumber: 1 };

const render = (h = hub()) => renderToStaticMarkup(<LegalDocumentsContent {...h} />);

describe('LegalDocumentsContent', () => {
  beforeEach(() => {
    query = '';
  });

  it('keeps the old Other Documents list until the CoFabri documents are published', () => {
    const html = render();
    expect(html).toContain('href="/legal/tradecraft-terms-of-use"');
    expect(html).toContain('href="/legal/luxier-terms-of-use"');
    expect(html).toContain('OLD-LIST-MARKER');
  });

  it('drops the old list once a CoFabri document is published, and shows the CoFabri group', () => {
    const html = render(hub([cofabriDoc]));
    expect(html).not.toContain('OLD-LIST-MARKER');
    expect(html).toContain('href="/legal/cofabri-privacy-notice"');
    expect(html).toContain('data-group="cofabri"');
  });

  it.each(['app=Tradecraft', 'app=tradecraft'])('?%s shows only that app', (q) => {
    query = q;
    const html = render();
    expect(html).toContain('href="/legal/tradecraft-terms-of-use"');
    expect(html).not.toContain('href="/legal/luxier-terms-of-use"');
    expect(html).toContain('Show All Documents');
    expect(html).not.toContain('OLD-LIST-MARKER');
  });

  it('never shows another app\'s documents for an app with none', () => {
    query = 'app=Praxis';
    const html = render();
    expect(html).not.toContain('href="/legal/');
    expect(html).toContain('No documents published for Praxis yet');
    expect(html).toContain('Show All Documents');
  });

  it('shows app and type filters, with All selected by default', () => {
    const html = render(hub([cofabriDoc]));
    expect(html).toContain('All apps');
    expect(html).toContain('All types');
    expect(html).toContain('>Tradecraft</button>');
    expect(html).toContain('>Privacy</button>');
    expect(html).toContain('>Terms</button>');
  });

  it('?type=terms shows only Terms documents, and combines with ?app=', () => {
    query = 'type=terms';
    let html = render(hub([cofabriDoc]));
    expect(html).toContain('href="/legal/tradecraft-terms-of-use"');
    expect(html).not.toContain('href="/legal/cofabri-privacy-notice"');
    query = 'type=terms&app=luxier';
    html = render(hub([cofabriDoc]));
    expect(html).toContain('href="/legal/luxier-terms-of-use"');
    expect(html).not.toContain('href="/legal/tradecraft-terms-of-use"');
  });

  it('an unknown ?type= is ignored instead of landing on an empty page', () => {
    query = 'type=Policy';
    expect(render(hub([cofabriDoc]))).toContain('href="/legal/cofabri-privacy-notice"');
  });

  it('a search with no match says so once the old list is retired', () => {
    query = 'search=BAA';
    expect(render(hub([cofabriDoc]))).toContain('No documents match');
  });

  it('says so when there are no documents at all', () => {
    expect(renderToStaticMarkup(<LegalDocumentsContent groups={[]} cofabriLive />)).toContain('Documents are not available right now');
  });
});
