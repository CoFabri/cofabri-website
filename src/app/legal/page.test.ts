import { describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';

const policy = { slug: 'mavenos-privacy-notice', title: 'MavenOS Privacy Notice', apps: ['maven-os'] };

vi.mock('@/lib/api-client', () => ({
  getPolicies: vi.fn(async () => [policy]),
  getApps: vi.fn(async () => [{ id: 'maven-os', name: 'MavenOS' }]),
  // The marketing list hides developers-only apps; legal documents must not depend on it.
  getMarketingApps: vi.fn(async () => []),
}));
vi.mock('./LegalDocumentsContent', () => ({ default: () => null }));
vi.mock('@/components/ui/core-loader', () => ({ CoreLoader: () => null }));

describe('/legal', () => {
  it('names the group of a developers-only app such as MavenOS', async () => {
    const { default: Page } = await import('./page');
    const tree = (await Page()) as ReactElement<{ children: ReactElement<{ policyGroups: unknown }> }>;
    expect(tree.props.children.props.policyGroups).toEqual([{ appId: 'maven-os', appName: 'MavenOS', policies: [policy] }]);
  });
});
