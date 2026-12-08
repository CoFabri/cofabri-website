import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';

const state = vi.hoisted(() => ({ policies: [] as unknown[], subprocessors: null as unknown }));

vi.mock('@/lib/api-client', () => ({
  getPolicies: vi.fn(async () => state.policies),
  getApps: vi.fn(async () => [{ id: 'maven-os', name: 'MavenOS', status: 'Beta' }]),
  getSubprocessors: vi.fn(async () => state.subprocessors),
  // The marketing list hides developers-only apps; legal documents must not depend on it.
  getMarketingApps: vi.fn(async () => []),
}));
vi.mock('./LegalDocumentsContent', () => ({ default: () => null }));
vi.mock('@/components/ui/core-loader', () => ({ CoreLoader: () => null }));

type Props = { groups: { appId: string; appName: string }[]; cofabriLive: boolean };
async function render() {
  const { default: Page } = await import('./page');
  const tree = (await Page()) as ReactElement<{ children: ReactElement<Props> }>;
  return tree.props.children.props;
}

describe('/legal', () => {
  beforeEach(() => {
    state.policies = [];
    state.subprocessors = null;
  });

  it('always names the MavenOS card, even with no policies (a developers-only app)', async () => {
    const props = await render();
    expect(props.cofabriLive).toBe(false);
    expect(props.groups.map((g) => [g.appId, g.appName])).toEqual([['maven-os', 'MavenOS']]);
  });

  it('puts the CoFabri group first once a CoFabri document is published', async () => {
    state.policies = [{ slug: 'cofabri-privacy-notice', title: 'CoFabri Privacy Notice', apps: ['cofabri'], versionNumber: 1 }];
    state.subprocessors = { versionNumber: 1 };
    const props = await render();
    expect(props.cofabriLive).toBe(true);
    expect(props.groups.map((g) => g.appId)).toEqual(['cofabri', 'maven-os']);
  });
});
