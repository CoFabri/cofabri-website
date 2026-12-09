import { describe, expect, it } from 'vitest';
import type { App, PolicySummary } from './api-client';
import { buildHubLayout, filterHubGroups, policyKind } from './legal-hub';

const app = (id: string, name: string, status = 'Live'): App => ({ id, name, status, faviconUrl: `https://x/${id}.svg`, primaryColor: '#123456' });
const policy = (slug: string, title: string, apps: string[], versionNumber = 1): PolicySummary => ({
  slug, title, policyType: 'legal', apps, versionNumber, publishedAt: '2026-12-09T00:00:00Z',
});

const apps = [
  app('maven-os', 'MavenOS', 'Beta'),
  app('medoura', 'Medoura'),
  app('praxis', 'Praxis'),
  app('rx-bridge', 'RxBridge'),
  app('gathr', 'Gathr', 'In Development'),
  app('tradecraft', 'Tradecraft', 'In Development'),
];
const tradecraft = [policy('tradecraft-terms-of-use', 'Terms of Use', ['tradecraft']), policy('tradecraft-privacy-policy', 'Privacy Policy', ['tradecraft'])];
const privacy = policy('cofabri-privacy-notice', 'CoFabri Privacy Notice', ['cofabri']);
const terms = policy('cofabri-terms-of-use', 'CoFabri Terms of Use', ['cofabri']);
const titles = (g?: { documents: { title: string }[] }) => g?.documents.map((d) => d.title);

describe('policyKind', () => {
  it('reads the kind from title or slug', () => {
    expect(policyKind(privacy)).toBe('privacy');
    expect(policyKind(terms)).toBe('terms');
    expect(policyKind(policy('x-dpa', 'Data Processing Addendum', []))).toBe('dpa');
    expect(policyKind(policy('maven-os-data-processing-agreement', 'MavenOS Data Processing Agreement', []))).toBe('dpa');
    expect(policyKind(policy('maven-os-security', 'MavenOS Security', []))).toBe('security');
    expect(policyKind(policy('maven-os-billing-authorization', 'MavenOS Billing Authorization', []))).toBe('billing');
  });
});

describe('buildHubLayout before any CoFabri document is published', () => {
  const layout = buildHubLayout({ policies: tradecraft, apps, subprocessorsPublished: true });

  it('has no CoFabri group and keeps the old list', () => {
    expect(layout.cofabri).toBeNull();
    expect(layout.cofabriLive).toBe(false);
  });
  it('shows the MavenOS card with its four documents on mavenx.co, plus Subprocessors', () => {
    const mos = layout.groups.find((g) => g.appId === 'maven-os');
    expect(mos?.appName).toBe('MavenOS');
    expect(mos?.documents.filter((d) => d.external).map((d) => d.href)).toEqual([
      'https://mavenx.co/mavenos/legal/privacy',
      'https://mavenx.co/mavenos/legal/terms',
      'https://mavenx.co/mavenos/legal/dpa',
      'https://mavenx.co/mavenos/security',
    ]);
    expect(mos?.documents.at(-1)?.href).toBe('/legal/subprocessors#maven-os');
  });
  it('lists Subprocessors under every app card now, but no shared Privacy or Terms', () => {
    const t = layout.groups.find((g) => g.appId === 'tradecraft');
    expect(titles(t)).toEqual(['Privacy Policy', 'Terms of Use', 'Subprocessors']);
    expect(layout.groups.map((g) => g.appId)).toEqual(['maven-os', 'medoura', 'praxis', 'rx-bridge', 'tradecraft']);
    expect(titles(layout.groups.find((g) => g.appId === 'praxis'))).toEqual(['Subprocessors']);
    expect(layout.groups.flatMap((g) => g.documents).some((d) => d.shared && d.kind !== 'subprocessors')).toBe(false);
  });
  it('leaves the cards as they were when no list is published', () => {
    const l = buildHubLayout({ policies: tradecraft, apps, subprocessorsPublished: false });
    expect(l.groups.map((g) => g.appId)).toEqual(['maven-os', 'tradecraft']);
  });
  it('omits the MavenOS Subprocessors link when no list is published', () => {
    const l = buildHubLayout({ policies: [], apps, subprocessorsPublished: false });
    expect(l.groups[0].documents.every((d) => d.external)).toBe(true);
  });
});

describe('buildHubLayout once the Privacy Notice is published (Terms later)', () => {
  const layout = buildHubLayout({ policies: [...tradecraft, privacy], apps, subprocessorsPublished: true });
  const group = (id: string) => layout.groups.find((g) => g.appId === id);

  it('renders the CoFabri group with what is published', () => {
    expect(layout.cofabriLive).toBe(true);
    expect(titles(layout.cofabri!)).toEqual(['CoFabri Privacy Notice', 'Subprocessors']);
  });
  it('shows the shared Privacy Notice under live apps without their own, labelled shared', () => {
    const praxis = group('praxis')!;
    expect(titles(praxis)).toEqual(['CoFabri Privacy Notice', 'Subprocessors']);
    expect(praxis.documents[0].shared).toBe(true);
    expect(group('rx-bridge')).toBeTruthy();
  });
  it('never shows the shared Privacy or Terms under MavenOS or Medoura, but Subprocessors yes', () => {
    expect(titles(group('medoura'))).toEqual(['Subprocessors']);
    expect(titles(group('maven-os'))).toEqual(['Privacy Notice', 'Terms of Use', 'Data Processing Agreement', 'Security', 'Subprocessors']);
  });
  it('does not add shared documents where an app has its own of that kind', () => {
    expect(titles(group('tradecraft'))).toEqual(['Privacy Policy', 'Terms of Use', 'Subprocessors']);
  });
  it('skips apps that are not live and have no documents', () => {
    expect(group('gathr')).toBeUndefined();
  });
});

describe('buildHubLayout with both CoFabri documents', () => {
  it('fills each kind separately', () => {
    const own = policy('praxis-terms', 'Praxis Terms', ['praxis']);
    const layout = buildHubLayout({ policies: [privacy, terms, own], apps, subprocessorsPublished: false });
    expect(titles(layout.cofabri!)).toEqual(['CoFabri Privacy Notice', 'CoFabri Terms of Use']);
    const praxis = layout.groups.find((g) => g.appId === 'praxis');
    expect(titles(praxis)).toEqual(['CoFabri Privacy Notice', 'Praxis Terms']);
    expect(layout.groups.find((g) => g.appId === 'rx-bridge')?.documents.every((d) => d.shared)).toBe(true);
  });
  it('lists no Subprocessors link when no list is published', () => {
    const layout = buildHubLayout({ policies: [privacy], apps, subprocessorsPublished: false });
    expect(layout.groups.flatMap((g) => g.documents).some((d) => d.kind === 'subprocessors')).toBe(false);
  });
});

describe('filterHubGroups', () => {
  it('matches app name or document title', () => {
    const layout = buildHubLayout({ policies: [privacy], apps, subprocessorsPublished: true });
    expect(filterHubGroups(layout.groups, 'medoura').map((g) => g.appId)).toEqual(['medoura']);
    expect(filterHubGroups(layout.groups, 'zzz')).toEqual([]);
  });
});

describe('buildHubLayout once the MavenOS documents are in the library', () => {
  const mavenos = [
    policy('maven-os-terms-of-service', 'MavenOS Terms of Service', ['maven-os']),
    policy('maven-os-privacy-notice', 'MavenOS Privacy Notice', ['maven-os']),
    policy('maven-os-data-processing-agreement', 'MavenOS Data Processing Agreement', ['maven-os']),
    policy('maven-os-security', 'MavenOS Security', ['maven-os']),
    policy('maven-os-billing-authorization', 'MavenOS Billing Authorization', ['maven-os']),
  ];
  const layout = buildHubLayout({ policies: [...mavenos, privacy, terms], apps, subprocessorsPublished: true });
  const mos = layout.groups.find((g) => g.appId === 'maven-os');

  it('links all five to cofabri.com pages, with no leftover mavenx.co link and no shared CoFabri document', () => {
    expect(mos?.documents.some((d) => d.external)).toBe(false);
    expect(mos?.documents.map((d) => d.href)).toEqual([
      '/legal/maven-os-privacy-notice',
      '/legal/maven-os-terms-of-service',
      '/legal/maven-os-data-processing-agreement',
      '/legal/maven-os-billing-authorization',
      '/legal/maven-os-security',
      '/legal/subprocessors#maven-os',
    ]);
    expect(mos?.documents.some((d) => d.shared && d.kind !== 'subprocessors')).toBe(false);
  });
});
