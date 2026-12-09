import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import PolicyDocumentsSection from './PolicyDocumentsSection';
import { buildHubLayout } from '@/lib/legal-hub';

const apps = [
  { id: 'tradecraft', name: 'Tradecraft', status: 'Live', faviconUrl: 'https://files.cofabri.com/logos/tradecraft/favicon.svg', primaryColor: '#14594C' },
  { id: 'maven-os', name: 'MavenOS', status: 'Beta' },
];
const layout = buildHubLayout({
  policies: [
    { slug: 'tradecraft-terms-of-use', title: 'Terms Of Use', policyType: 'legal', apps: ['tradecraft'], versionNumber: 2, publishedAt: '2026-10-01T00:00:00Z' },
    { slug: 'cofabri-privacy-notice', title: 'CoFabri Privacy Notice', policyType: 'legal', apps: ['cofabri'], versionNumber: 1 },
  ],
  apps,
  subprocessorsPublished: true,
});
const groups = [layout.cofabri!, ...layout.groups];

describe('PolicyDocumentsSection', () => {
  it('renders nothing when there are no groups', () => {
    expect(renderToStaticMarkup(<PolicyDocumentsSection groups={[]} search="" />)).toBe('');
  });
  it('renders the CoFabri group first, then app groups with marks', () => {
    const html = renderToStaticMarkup(<PolicyDocumentsSection groups={groups} search="" />);
    expect(html.indexOf('data-group="cofabri"')).toBeLessThan(html.indexOf('data-group="maven-os"'));
    expect(html).toContain('href="/legal/tradecraft-terms-of-use"');
    expect(html).toContain('href="/legal/cofabri-privacy-notice"');
    expect(html).toContain('Shared CoFabri Document');
    expect(html).toContain('data-testid="app-mark"');
    expect(html).not.toContain('background-color');
  });
  it('the CoFabri group shows the site mark, not a letter', () => {
    const html = renderToStaticMarkup(<PolicyDocumentsSection groups={groups} search="" />);
    const cofabri = html.slice(html.indexOf('data-group="cofabri"'), html.indexOf('data-group="maven-os"'));
    expect(cofabri).toContain('alt="CoFabri"');
  });
  it('MavenOS links open mavenx.co in a new tab; the Subprocessors link carries the app anchor', () => {
    const html = renderToStaticMarkup(<PolicyDocumentsSection groups={groups} search="" />);
    expect(html).toContain('href="https://mavenx.co/mavenos/security" target="_blank" rel="noopener noreferrer"');
    expect(html).toContain('href="/legal/subprocessors#maven-os"');
  });
  it('document links look like buttons, not text links', () => {
    const html = renderToStaticMarkup(<PolicyDocumentsSection groups={groups} search="" />);
    expect(html).toContain('data-slot="button"');
    expect(html).not.toContain('Read Document →');
  });
  it('filters by search and renders nothing when nothing matches', () => {
    const html = renderToStaticMarkup(<PolicyDocumentsSection groups={groups} search="terms of use" />);
    expect(html).toContain('tradecraft-terms-of-use');
    expect(html).not.toContain('cofabri-privacy-notice');
    expect(renderToStaticMarkup(<PolicyDocumentsSection groups={groups} search="zzz" />)).toBe('');
  });
});
