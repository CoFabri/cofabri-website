import type { App, PolicySummary } from './api-client';

/** The product id the shared CoFabri documents are linked to in the policy library. */
export const SHARED_APP_ID = 'cofabri';

/** Apps whose own documents control: the shared Privacy Notice and Terms of Use are never shown under them. */
export const OWN_DOCUMENT_APP_IDS = ['maven-os', 'medoura'];

const LIVE_STATUSES = ['Live', 'Active', 'Beta'];

export type HubDocKind = 'privacy' | 'terms' | 'other' | 'dpa' | 'security' | 'subprocessors' | 'billing';

export interface HubDoc {
  id: string;
  title: string;
  kind: HubDocKind;
  href: string;
  /** Opens on another site (MavenOS documents live on mavenx.co for now). */
  external: boolean;
  /** A CoFabri document shown under a product that has no version of its own. */
  shared: boolean;
  versionNumber?: number;
  publishedAt?: string;
}

export interface HubGroup {
  appId: string;
  appName: string;
  faviconUrl?: string;
  primaryColor?: string;
  documents: HubDoc[];
}

export interface HubLayout {
  /** The CoFabri group; null until at least one CoFabri document is published. */
  cofabri: HubGroup | null;
  groups: HubGroup[];
  /** True once a CoFabri document is published. Until then /legal looks as it did, plus the MavenOS card. */
  cofabriLive: boolean;
}

const MAVENOS_ID = 'maven-os';
const MAVENOS_BASE = 'https://mavenx.co/mavenos';

const MAVENOS_DOCUMENTS: { kind: HubDocKind; title: string; href: string }[] = [
  { kind: 'privacy', title: 'Privacy Notice', href: `${MAVENOS_BASE}/legal/privacy` },
  { kind: 'terms', title: 'Terms of Use', href: `${MAVENOS_BASE}/legal/terms` },
  { kind: 'dpa', title: 'Data Processing Agreement', href: `${MAVENOS_BASE}/legal/dpa` },
  { kind: 'security', title: 'Security', href: `${MAVENOS_BASE}/security` },
];

const KIND_RANK: Record<HubDocKind, number> = {
  privacy: 0,
  terms: 1,
  other: 2,
  dpa: 3,
  billing: 4,
  security: 5,
  subprocessors: 6,
};

/** Labels for the document-type filter, in display order. `?type=` takes the key. */
export const KIND_LABELS: Record<HubDocKind, string> = {
  privacy: 'Privacy',
  terms: 'Terms',
  dpa: 'Data Processing',
  billing: 'Billing',
  security: 'Security',
  subprocessors: 'Subprocessors',
  other: 'Other',
};

export function isHubDocKind(value: string): value is HubDocKind {
  return Object.prototype.hasOwnProperty.call(KIND_LABELS, value);
}

/** The document types present in these groups, in display order. */
export function kindsPresent(groups: HubGroup[]): HubDocKind[] {
  const present = new Set(groups.flatMap((g) => g.documents.map((d) => d.kind)));
  return (Object.keys(KIND_LABELS) as HubDocKind[]).filter((k) => present.has(k));
}

/** Keep only documents of one type; groups left empty drop out. */
export function filterHubByKind<T extends HubGroup>(groups: T[], kind: HubDocKind | ''): T[] {
  if (!kind) return groups;
  return groups
    .map((g) => ({ ...g, documents: g.documents.filter((d) => d.kind === kind) }))
    .filter((g) => g.documents.length > 0);
}

export function policyKind(policy: Pick<PolicySummary, 'title' | 'slug'>): HubDocKind {
  const text = `${policy.title} ${policy.slug}`.toLowerCase();
  if (text.includes('subprocessor')) return 'subprocessors';
  if (text.includes('billing')) return 'billing';
  if (text.includes('privacy')) return 'privacy';
  if (text.includes('terms')) return 'terms';
  if (text.includes('data processing')) return 'dpa';
  if (text.includes('security') && !text.includes('policy')) return 'security';
  return 'other';
}

const titleCaseId = (id: string) =>
  id
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

function policyDoc(policy: PolicySummary, shared: boolean): HubDoc {
  return {
    id: policy.slug,
    title: policy.title,
    kind: policyKind(policy),
    href: `/legal/${policy.slug}`,
    external: false,
    shared,
    versionNumber: policy.versionNumber,
    publishedAt: policy.publishedAt,
  };
}

const sortDocs = (docs: HubDoc[]) =>
  [...docs].sort((a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind] || a.title.localeCompare(b.title));

function subprocessorsDoc(anchor?: string): HubDoc {
  return {
    id: `subprocessors${anchor ? `-${anchor}` : ''}`,
    title: 'Subprocessors',
    kind: 'subprocessors',
    href: anchor ? `/legal/subprocessors#${anchor}` : '/legal/subprocessors',
    external: false,
    shared: !!anchor,
  };
}

/**
 * Lays out /legal. Pure function of what the API returned, so it is easy to test.
 *
 * - The CoFabri group (Privacy Notice, Terms of Use, Subprocessors) exists only once a CoFabri document is published.
 * - Each live product lists its own documents; for Privacy and Terms it has none of its own it gets the shared
 *   CoFabri one (never MavenOS or Medoura), once a CoFabri document is published. Subprocessors is listed under every
 *   product as soon as the list is published, whether or not any CoFabri document is.
 * - MavenOS always has a card linking to its documents where they live today.
 */
export function buildHubLayout(input: {
  policies: PolicySummary[];
  apps: App[];
  subprocessorsPublished: boolean;
}): HubLayout {
  const { policies, apps, subprocessorsPublished } = input;
  const appById = new Map(apps.map((a) => [a.id, a]));

  const shared = policies.filter((p) => p.apps.includes(SHARED_APP_ID));
  const cofabriLive = shared.length > 0;

  const ownByApp = new Map<string, PolicySummary[]>();
  for (const policy of policies) {
    if (policy.apps.includes(SHARED_APP_ID)) continue;
    for (const appId of policy.apps) ownByApp.set(appId, [...(ownByApp.get(appId) ?? []), policy]);
  }

  const appIds = new Set<string>([MAVENOS_ID, ...ownByApp.keys()]);
  if (cofabriLive || subprocessorsPublished) {
    for (const app of apps) if (LIVE_STATUSES.includes(app.status)) appIds.add(app.id);
  }

  const groups: HubGroup[] = [];
  for (const appId of appIds) {
    const app = appById.get(appId);
    const own = (ownByApp.get(appId) ?? []).map((p) => policyDoc(p, false));
    const docs: HubDoc[] = [...own];

    if (appId === MAVENOS_ID) {
      for (const d of MAVENOS_DOCUMENTS) {
        if (own.some((o) => o.kind === d.kind)) continue;
        docs.push({ id: `mavenos-${d.kind}`, title: d.title, kind: d.kind, href: d.href, external: true, shared: false });
      }
    }

    if (cofabriLive && !OWN_DOCUMENT_APP_IDS.includes(appId)) {
      for (const policy of shared) {
        const kind = policyKind(policy);
        if (kind !== 'privacy' && kind !== 'terms') continue;
        if (docs.some((d) => d.kind === kind)) continue;
        docs.push(policyDoc(policy, true));
      }
    }

    if (subprocessorsPublished) docs.push(subprocessorsDoc(appId));

    if (docs.length === 0) continue;
    groups.push({
      appId,
      appName: app?.name ?? titleCaseId(appId),
      faviconUrl: app?.faviconUrl,
      primaryColor: app?.primaryColor,
      documents: sortDocs(docs),
    });
  }
  groups.sort((a, b) => a.appName.localeCompare(b.appName));

  let cofabri: HubGroup | null = null;
  if (cofabriLive) {
    const docs = shared.map((p) => policyDoc(p, false));
    if (subprocessorsPublished) docs.push(subprocessorsDoc());
    cofabri = { appId: SHARED_APP_ID, appName: 'CoFabri', documents: sortDocs(docs) };
  }

  return { cofabri, groups, cofabriLive };
}

export function filterHubGroups<T extends HubGroup>(groups: T[], search: string): T[] {
  const q = search.trim().toLowerCase();
  if (!q) return groups;
  return groups
    .map((group) =>
      group.appName.toLowerCase().includes(q)
        ? group
        : { ...group, documents: group.documents.filter((d) => d.title.toLowerCase().includes(q)) },
    )
    .filter((group) => group.documents.length > 0);
}
