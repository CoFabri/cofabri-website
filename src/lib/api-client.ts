// src/lib/api-client.ts
const COFABRI_API_BASE_URL = process.env.COFABRI_API_BASE_URL;

class CofabriApiError extends Error {
  constructor(public status: number, path: string, statusText: string) {
    super(`cofabri-api error on ${path}: ${status} ${statusText}`);
    this.name = 'CofabriApiError';
  }
}

// api.cofabri.com occasionally drops the TLS handshake (ECONNRESET) or returns a
// 502/503/504 for a moment. Retry those a couple of times so a blip doesn't
// surface as a runtime error (and an auto-created Core task); real 4xx/5xx
// responses and persistent outages still fall through to the caller.
const RETRY_DELAYS_MS = [200, 600];
const TRANSIENT_STATUSES = new Set([502, 503, 504]);

async function fetchWithRetry(url: string, init?: RequestInit): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const delay = RETRY_DELAYS_MS[attempt];
    try {
      const res = await fetch(url, init ?? { next: { revalidate: 300 } });
      if (delay === undefined || !TRANSIENT_STATUSES.has(res.status)) return res;
    } catch (error) {
      if (delay === undefined) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  if (!COFABRI_API_BASE_URL) {
    throw new Error('COFABRI_API_BASE_URL is not configured');
  }
  // 5-minute ISR window: CMS-driven marketing content doesn't need per-request
  // freshness, and this is what lets every page reading through this client
  // render statically/incrementally instead of force-dynamic on every request.
  const res = await fetchWithRetry(`${COFABRI_API_BASE_URL}${path}`, init);
  if (!res.ok) {
    throw new CofabriApiError(res.status, path, res.statusText);
  }
  return res.json();
}

export interface BetaStatement {
  statement: string;
  order: number;
}

export interface App {
  id: string;
  name: string;
  description?: string;
  url?: string;
  screenshot?: string;
  faviconUrl?: string;
  primaryColor?: string;
  status: string;
  category?: string;
  feature1?: string;
  feature2?: string;
  feature3?: string;
  launchDate?: string;
  releaseDate?: string;
  featureOnWebsite?: boolean;
  betaStatements?: BetaStatement[];
  betaCapacity?: number | null;
  betaSpotsFilled?: number;
  documentation?: string;
  /** 'cofabri_service' rows are services (listed under /services), everything else is an app. */
  projectType?: string;
  /** For a service, the app_id of the app it runs on. */
  linkedAppId?: string;
  /** Service page copy from apps.metadata.service. Validated by parseServiceContent before use. */
  service?: unknown;
  /** Self-service checkout links from apps.metadata.checkout (apps only; never set for services). */
  checkout?: { monthly?: string; annual?: string };
}

interface AppRow {
  app_id: string;
  app_name: string;
  high_level_description: string | null;
  app_url: string | null;
  favicon_url: string | null;
  primary_color: string | null;
  lifecycle_stage: string | null;
  category: string | null;
  feature_1: string | null;
  feature_2: string | null;
  feature_3: string | null;
  launch_date: string | null;
  latest_release_date: string | null;
  featured_app: boolean;
  documentation: string | null;
  project_type?: string | null;
  linked_app_id?: string | null;
  service?: unknown;
  checkout?: { monthly?: string | null; annual?: string | null } | null;
  // Only present on the single-app endpoint (getApp); the list endpoint
  // (getApps) never includes it.
  beta_statements?: BetaStatement[];
  beta_capacity?: number | null;
  beta_spots_filled?: number;
}

// The only values statusPillClasses/statusDotClasses (app-display.ts) and
// actionLabel/actionHref actually match against. lifecycle_stage is a free-text
// Supabase column with no CHECK constraint, so normalize casing/separators here
// rather than relying on admins to type an exact match -- a wrong-cased value
// silently fell through to an unstyled badge before this existed.
export const KNOWN_LIFECYCLE_STATUSES = ['Live', 'Active', 'Beta', 'In Development'];

// apps.category is a lowercase snake_case enum in cofabri-core (e.g. "professional_services");
// humanize it for display rather than showing the raw db value.
function humanizeCategory(raw: string): string {
  return raw
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function normalizeStatus(raw: string | null): string {
  const value = (raw ?? '').trim();
  if (!value) return 'Live';
  const normalized = value.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const match = KNOWN_LIFECYCLE_STATUSES.find((s) => s.toLowerCase() === normalized);
  // Unrecognized values pass through as-is (still get the default badge style)
  // instead of being mangled, so a genuinely new status is easy to spot in the UI.
  return match ?? value;
}

function mapApp(row: AppRow): App {
  return {
    id: row.app_id,
    name: row.app_name,
    description: row.high_level_description || 'No description available',
    url: row.app_url || undefined,
    // No `screenshot` here: cofabri-api no longer returns one (the
    // app_featured_images table it came from was removed — every row was a
    // duplicate auto-generated social-share banner, never a real product
    // screenshot). `screenshot` stays on the App type below only because
    // AppPreviewCard's internal /preview tool sets it directly on a
    // hand-built mock App, independent of this mapping.
    faviconUrl: row.favicon_url || undefined,
    primaryColor: row.primary_color || undefined,
    status: normalizeStatus(row.lifecycle_stage),
    category: row.category ? humanizeCategory(row.category) : undefined,
    feature1: row.feature_1 || undefined,
    feature2: row.feature_2 || undefined,
    feature3: row.feature_3 || undefined,
    launchDate: row.launch_date || undefined,
    releaseDate: row.latest_release_date || undefined,
    featureOnWebsite: row.featured_app,
    betaStatements: row.beta_statements,
    betaCapacity: row.beta_capacity,
    betaSpotsFilled: row.beta_spots_filled,
    documentation: row.documentation || undefined,
    projectType: row.project_type || undefined,
    linkedAppId: row.linked_app_id || undefined,
    service: row.service ?? undefined,
    checkout: mapCheckout(row.checkout),
  };
}

function mapCheckout(raw: AppRow['checkout']): App['checkout'] {
  if (!raw) return undefined;
  const monthly = raw.monthly || undefined;
  const annual = raw.annual || undefined;
  return monthly || annual ? { monthly, annual } : undefined;
}

export const SERVICE_PROJECT_TYPE = 'cofabri_service';

export function isService(app: Pick<App, 'projectType'>): boolean {
  return app.projectType === SERVICE_PROJECT_TYPE;
}

async function getAllApps(): Promise<App[]> {
  try {
    const rows = await apiFetch<AppRow[]>('/web/content/apps');
    return rows.map(mapApp);
  } catch (error) {
    console.error('Error fetching apps:', error);
    return [];
  }
}

// Apps only. Services (project_type = cofabri_service) are excluded here so
// every consumer (apps list, sitemap, changelog, roadmap, status, developers)
// stays app-only without each having to filter.
export async function getApps(): Promise<App[]> {
  return (await getAllApps()).filter((app) => !isService(app));
}

// Services only, in the order the API returns them (by name).
export async function getServices(): Promise<App[]> {
  return (await getAllApps()).filter(isService);
}

export async function getService(serviceId: string): Promise<App | null> {
  const app = await getApp(serviceId);
  return app && isService(app) ? app : null;
}

// Apps that exist only in the developer portal (/developers), never on the
// marketing site (/apps, changelog, sitemap app pages).
export const DEVELOPERS_ONLY_APP_IDS: string[] = ['maven-os'];

export async function getMarketingApps(): Promise<App[]> {
  const apps = await getApps();
  return apps.filter((app) => !DEVELOPERS_ONLY_APP_IDS.includes(app.id));
}

export async function getApp(appId: string): Promise<App | null> {
  try {
    const row = await apiFetch<AppRow>(`/web/content/apps/${encodeURIComponent(appId)}`);
    return mapApp(row);
  } catch (error) {
    if (!(error instanceof CofabriApiError && error.status === 404)) {
      console.error(`Error fetching app ${appId}:`, error);
    }
    return null;
  }
}

export interface KnowledgeBaseArticle {
  id: string;
  title: string;
  content: string;
  excerpt?: string;
  category: string;
  slug: string;
  author: string;
  authorProfile?: AuthorProfile;
  readTime: number;
  publishedAt: string;
  lastUpdated?: string;
  isPopular?: boolean;
  isFeatured?: boolean;
  tags?: string[];
  applications: LinkedApp[];
  logoUrl?: string;
  relatedTopics?: string[] | string;
}

export interface AuthorProfile {
  name: string;
  role?: string;
  bio?: string;
  twitterUrl?: string;
  linkedinUrl?: string;
  headshotUrl?: string;
  /** Public team-member id, set only when the author is listed on the About page. */
  teamMemberId?: string;
}

export interface LinkedApp {
  id: string;
  name: string;
  faviconUrl?: string;
  appUrl?: string;
}

interface KbArticleRow {
  id: string;
  article_title: string;
  article_content: string | null;
  excerpt: string | null;
  category: string;
  site_url_slug: string | null;
  author_name: string | null;
  read_time: number | null;
  last_updated: string | null;
  created_at?: string | null;
  is_popular: boolean | null;
  is_featured: boolean | null;
  tags: string[] | null;
  logo_url: string | null;
  applications?: KbApplicationRow[];
  related_topic_slugs?: string[];
  author?: KbAuthorRow | null;
}

interface KbAuthorRow {
  id: string;
  name: string | null;
  role: string | null;
  bio: string | null;
  twitter_url: string | null;
  linkedin_url: string | null;
  headshot_url: string | null;
  team_member_id?: string | null;
}

interface KbApplicationRow {
  app_id: string;
  app_name: string;
  favicon_url: string | null;
  app_url: string | null;
}

// kb_article_category enum values from Supabase, mapped to display labels.
const KB_CATEGORY_LABELS: Record<string, string> = {
  how_to_guide: 'How-To Guide',
  faq: 'FAQ',
  troubleshooting: 'Troubleshooting',
  release_notes: 'Release Notes',
  best_practices: 'Best Practices',
  other: 'Other',
  internal_reference: 'Internal Reference',
  brand_brief: 'Brand Brief',
};

function mapAuthor(row: KbAuthorRow): AuthorProfile | undefined {
  if (!row.name) return undefined;
  return {
    name: row.name,
    role: row.role || undefined,
    bio: row.bio || undefined,
    twitterUrl: row.twitter_url || undefined,
    linkedinUrl: row.linkedin_url || undefined,
    headshotUrl: row.headshot_url || undefined,
    teamMemberId: row.team_member_id || undefined,
  };
}

function mapApplication(row: KbApplicationRow): LinkedApp {
  return {
    id: row.app_id,
    name: row.app_name,
    faviconUrl: row.favicon_url || undefined,
    appUrl: row.app_url || undefined,
  };
}

function mapKbArticle(row: KbArticleRow): KnowledgeBaseArticle {
  return {
    id: row.id,
    title: row.article_title,
    content: row.article_content || '',
    excerpt: row.excerpt || undefined,
    category: KB_CATEGORY_LABELS[row.category] || row.category,
    slug: row.site_url_slug || row.id,
    author: row.author_name || '',
    authorProfile: row.author ? mapAuthor(row.author) : undefined,
    readTime: row.read_time || 0,
    // No dedicated published date exists in Core; created_at is the closest real one.
    publishedAt: row.created_at || row.last_updated || '',
    lastUpdated: row.last_updated || undefined,
    isPopular: row.is_popular || undefined,
    isFeatured: row.is_featured || undefined,
    tags: row.tags || [],
    applications: (row.applications || []).map(mapApplication),
    logoUrl: row.logo_url || undefined,
    relatedTopics: row.related_topic_slugs,
  };
}

export async function getKnowledgeBaseArticles(): Promise<KnowledgeBaseArticle[]> {
  try {
    const rows = await apiFetch<KbArticleRow[]>('/web/content/knowledge-base');
    return rows.map(mapKbArticle);
  } catch (error) {
    console.error('Error fetching knowledge base articles:', error);
    return [];
  }
}

export async function getKnowledgeBaseArticle(slug: string): Promise<KnowledgeBaseArticle | null> {
  try {
    const row = await apiFetch<KbArticleRow>(`/web/content/knowledge-base/${encodeURIComponent(slug)}`);
    return mapKbArticle(row);
  } catch (error) {
    if (!(error instanceof CofabriApiError && error.status === 404)) {
      console.error('Error fetching knowledge base article:', error);
    }
    return null;
  }
}

export async function getKnowledgeBaseArticlesBySlugs(slugs: string[]): Promise<KnowledgeBaseArticle[]> {
  if (slugs.length === 0) return [];
  const all = await getKnowledgeBaseArticles();
  const slugSet = new Set(slugs);
  return all.filter((article) => slugSet.has(article.slug));
}

export async function getFeaturedKnowledgeBaseArticles(): Promise<KnowledgeBaseArticle[]> {
  try {
    const rows = await apiFetch<KbArticleRow[]>('/web/content/knowledge-base?featured=true');
    return rows.map(mapKbArticle).slice(0, 6);
  } catch (error) {
    console.error('Error fetching featured knowledge base articles:', error);
    return [];
  }
}

export interface RoadmapFeatureApp {
  id: string;
  name: string;
}

export interface RoadmapFeature {
  id: string;
  name: string;
  description: string;
  status: string;
  milestone: string;
  releaseType: string;
  releasedDate?: string;
  // Every app linked to this release, in app_release_applications order.
  // `application` below is always apps[0]?.id -- kept only because a few call
  // sites (CompactRoadmap, RoadmapOverlay) still only ever show one app per
  // item. Anything that needs to account for every linked app should read
  // `apps` instead of `application`.
  apps: RoadmapFeatureApp[];
  application?: string;
  applicationUrl?: string;
  featuresAndChanges?: string;
  releaseNotes?: string;
}

interface PublicReleaseAppRow {
  app_id: string;
  app_name: string;
}

interface PublicReleaseRow {
  id: string;
  release_name: string;
  public_description: string | null;
  release_type: string | null;
  milestone: string | null;
  target_release_date: string | null;
  released_date: string | null;
  status: string;
  apps: PublicReleaseAppRow[];
}

// Real values of the app_release_status enum in Supabase, mapped to the
// Title Case labels the UI (filters, badges) expects.
const ROADMAP_STATUS_MAP: Record<string, string> = {
  planned: 'Planned',
  in_progress: 'In Progress',
  released: 'Released',
  delayed: 'Delayed',
  cancelled: 'Cancelled',
};

function mapRoadmapItem(row: PublicReleaseRow): RoadmapFeature {
  const apps = (row.apps || []).map((a) => ({ id: a.app_id, name: a.app_name }));
  return {
    id: row.id,
    name: row.release_name,
    description: row.public_description || '',
    status: ROADMAP_STATUS_MAP[row.status] || row.status,
    milestone: row.milestone || '',
    releaseType: row.release_type || '',
    releasedDate: row.released_date || row.target_release_date || undefined,
    apps,
    application: apps[0]?.id,
    applicationUrl: undefined,
    featuresAndChanges: undefined,
    releaseNotes: undefined,
  };
}

export async function getRoadmapFeatures(): Promise<RoadmapFeature[]> {
  try {
    const rows = await apiFetch<PublicReleaseRow[]>('/web/content/releases');
    return rows.map(mapRoadmapItem);
  } catch (error) {
    console.error('Error fetching roadmap features:', error);
    return [];
  }
}

export interface AppRelease {
  name: string;
  description: string;
  releasedDate: string;
}

interface AppReleasePublicRow {
  release_name: string;
  public_description: string;
  released_date: string;
}

export async function getAppReleases(appId: string): Promise<AppRelease[]> {
  try {
    const rows = await apiFetch<AppReleasePublicRow[]>(`/web/content/apps/${encodeURIComponent(appId)}/releases`);
    return rows.map((row) => ({
      name: row.release_name,
      description: row.public_description,
      releasedDate: row.released_date,
    }));
  } catch (error) {
    console.error(`Error fetching releases for app ${appId}:`, error);
    return [];
  }
}

export interface TeamMember {
  id: string;
  name: string;
  roleTitle?: string;
  department?: string;
  bio?: string;
  photoUrl?: string;
  isFounder: boolean;
  sortOrder?: number | null;
  expertiseAreas?: string[];
}

interface TeamMemberRow {
  id: string;
  first_name: string;
  last_name: string;
  full_name: string | null;
  role_title: string | null;
  department: string | null;
  bio: string | null;
  profile_image_url: string | null;
  is_founder: boolean;
  sort_order: number | null;
  expertise_areas: string[] | null;
}

function mapTeamMember(row: TeamMemberRow): TeamMember {
  return {
    id: row.id,
    name: row.full_name || `${row.first_name} ${row.last_name}`,
    roleTitle: row.role_title || undefined,
    department: row.department || undefined,
    bio: row.bio || undefined,
    photoUrl: row.profile_image_url || undefined,
    isFounder: row.is_founder,
    sortOrder: row.sort_order,
    expertiseAreas: row.expertise_areas || undefined,
  };
}

export async function getTeam(): Promise<TeamMember[]> {
  try {
    const rows = await apiFetch<TeamMemberRow[]>('/web/content/team');
    return rows.map(mapTeamMember);
  } catch (error) {
    console.error('Error fetching team:', error);
    return [];
  }
}

export interface LegalDocument {
  id: string;
  title: string;
  description?: string;
  documentType: string;
  status: string;
  version: string;
  lastUpdated: string;
  documentUrl?: string;
  associatedApp?: string;
  category?: string;
  isPublic: boolean;
  tags?: string[];
}

interface LegalDocRow {
  id: string;
  document_name: string | null;
  title: string;
  document_type: string;
  status: string;
  version: number | null;
  last_updated: string | null;
  effective_date: string | null;
}

// kb_contract_document_type enum values from Supabase, mapped to display labels.
const LEGAL_DOCUMENT_TYPE_LABELS: Record<string, string> = {
  contract: 'Contract',
  t_c: 'Terms & Conditions',
  privacy_policy: 'Privacy Policy',
  nda: 'NDA',
  license_agreement: 'License Agreement',
  other: 'Other',
  policy: 'Policy',
};

function mapLegalDocument(row: LegalDocRow): LegalDocument {
  return {
    id: row.id,
    title: row.title || row.document_name || 'Untitled Document',
    description: undefined,
    documentType: LEGAL_DOCUMENT_TYPE_LABELS[row.document_type] || row.document_type,
    status: row.status,
    version: String(row.version ?? '1.0'),
    lastUpdated: row.last_updated || row.effective_date || new Date().toISOString(),
    documentUrl: undefined,
    associatedApp: undefined,
    category: undefined,
    isPublic: true,
    tags: [],
  };
}

export async function getLegalDocuments(): Promise<LegalDocument[]> {
  try {
    const rows = await apiFetch<LegalDocRow[]>('/web/content/legal');
    return rows.map(mapLegalDocument);
  } catch (error) {
    console.error('Error fetching legal documents:', error);
    return [];
  }
}

export async function getLegalDocument(id: string): Promise<LegalDocument | null> {
  try {
    const row = await apiFetch<LegalDocRow>(`/web/content/legal/${encodeURIComponent(id)}`);
    return mapLegalDocument(row);
  } catch (error) {
    if (!(error instanceof CofabriApiError && error.status === 404)) {
      console.error('Error fetching legal document:', error);
    }
    return null;
  }
}

export interface PolicySummary {
  slug: string;
  title: string;
  policyType: string;
  apps: string[];
  versionNumber: number;
  publishedAt?: string;
}

export interface Policy extends PolicySummary {
  body: string;
}

interface PolicyRow {
  slug?: unknown;
  title?: unknown;
  policy_type?: unknown;
  apps?: unknown;
  version_number?: unknown;
  published_at?: unknown;
  body?: unknown;
}

const POLICY_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function mapPolicy(row: PolicyRow | null): PolicySummary | null {
  if (!row || typeof row.slug !== 'string' || typeof row.title !== 'string') return null;
  return {
    slug: row.slug,
    title: row.title,
    policyType: typeof row.policy_type === 'string' ? row.policy_type : 'legal',
    apps: Array.isArray(row.apps) ? row.apps.filter((a): a is string => typeof a === 'string') : [],
    versionNumber: typeof row.version_number === 'number' ? row.version_number : 1,
    publishedAt: typeof row.published_at === 'string' ? row.published_at : undefined,
  };
}

export async function getPolicies(): Promise<PolicySummary[]> {
  try {
    const rows = await apiFetch<PolicyRow[]>('/web/content/policies');
    if (!Array.isArray(rows)) return [];
    return rows.map(mapPolicy).filter((p): p is PolicySummary => p !== null);
  } catch (error) {
    // A 404 is expected until the API's policies route is deployed.
    if (error instanceof CofabriApiError && error.status === 404) {
      console.warn('Policies route not available yet:', error);
    } else {
      console.error('Error fetching policies:', error);
    }
    return [];
  }
}

export async function getPolicy(slug: string): Promise<Policy | null> {
  if (slug.length > 100 || !POLICY_SLUG_RE.test(slug)) return null;
  try {
    // Uncached: Next keeps serving a stale cached copy when the refresh is a 404, so a retired
    // document would otherwise stay visible.
    const row = await apiFetch<PolicyRow>(`/web/content/policies/${slug}`, { cache: 'no-store' });
    const base = mapPolicy(row);
    if (!base || typeof row.body !== 'string') return null;
    return { ...base, body: row.body };
  } catch (error) {
    if (!(error instanceof CofabriApiError && error.status === 404)) {
      console.error('Error fetching policy:', error);
    }
    return null;
  }
}

export interface SubprocessorProduct {
  appId: string;
  appName: string;
  note: string | null;
}

export interface SubprocessorVendor {
  id: string;
  name: string;
  legalName: string | null;
  purpose: string;
  status: 'in_use' | 'approved_not_in_use';
  allProducts: boolean;
  listUrl: string | null;
  products: SubprocessorProduct[];
}

export interface SubprocessorVersion {
  versionNumber: number;
  publishedAt: string;
  summary: string;
  vendors: SubprocessorVendor[];
}

export interface SubprocessorList extends SubprocessorVersion {
  earlierVersions: SubprocessorVersion[];
}

type Raw = Record<string, unknown>;
const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const asStr = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);

// Only https links are kept, so a bad value can never become a script link.
function safeHttps(v: unknown): string | null {
  const s = asStr(v);
  if (!s) return null;
  try {
    return new URL(s).protocol === 'https:' ? s : null;
  } catch {
    return null;
  }
}

function mapSubprocessorVendors(raw: unknown): SubprocessorVendor[] {
  if (!Array.isArray(raw)) return [];
  const out: SubprocessorVendor[] = [];
  for (const v of raw) {
    if (!isRaw(v)) continue;
    const id = asStr(v.id);
    const name = asStr(v.name);
    const status = v.status === 'in_use' || v.status === 'approved_not_in_use' ? v.status : null;
    if (!id || !name || !status) continue;
    const products: SubprocessorProduct[] = [];
    if (Array.isArray(v.products)) {
      for (const p of v.products) {
        if (!isRaw(p)) continue;
        const appId = asStr(p.app_id);
        if (!appId) continue;
        products.push({ appId, appName: asStr(p.app_name) ?? appId, note: asStr(p.note) });
      }
    }
    out.push({
      id,
      name,
      legalName: asStr(v.legal_name),
      purpose: asStr(v.purpose) ?? '',
      status,
      allProducts: v.all_products === true,
      listUrl: safeHttps(v.list_url),
      products,
    });
  }
  return out;
}

function mapSubprocessorVersion(raw: unknown): SubprocessorVersion | null {
  if (!isRaw(raw) || typeof raw.versionNumber !== 'number' || !asStr(raw.publishedAt)) return null;
  return {
    versionNumber: raw.versionNumber,
    publishedAt: raw.publishedAt as string,
    summary: asStr(raw.summary) ?? '',
    vendors: mapSubprocessorVendors(raw.vendors),
  };
}

// Returns null until the owner publishes the list in Core (the API answers 404 until then).
export async function getSubprocessors(): Promise<SubprocessorList | null> {
  try {
    const raw = await apiFetch<unknown>('/web/content/subprocessors', { cache: 'no-store' });
    const latest = mapSubprocessorVersion(raw);
    if (!latest || !isRaw(raw)) return null;
    const earlier = Array.isArray(raw.earlierVersions)
      ? raw.earlierVersions.map(mapSubprocessorVersion).filter((v): v is SubprocessorVersion => v !== null)
      : [];
    return { ...latest, earlierVersions: earlier };
  } catch (error) {
    if (!(error instanceof CofabriApiError && error.status === 404)) {
      console.error('Error fetching subprocessors:', error);
    }
    return null;
  }
}

export interface Banner {
  id: string;
  title: string;
  message: string;
  type: string;
  linkUrl?: string;
  linkText?: string;
  backgroundColor: string;
  textColor: string;
  priority: number;
}

interface BannerRow {
  id: string;
  title: string;
  message: string | null;
  type: string;
  link_url: string | null;
  link_text: string | null;
  background_color: string;
  text_color: string;
  priority: number;
}

function mapBanner(row: BannerRow): Banner {
  return {
    id: row.id,
    title: row.title,
    message: row.message || '',
    type: row.type,
    linkUrl: row.link_url || undefined,
    linkText: row.link_text || undefined,
    backgroundColor: row.background_color,
    textColor: row.text_color,
    priority: row.priority,
  };
}

export async function getBanners(): Promise<Banner[]> {
  try {
    const rows = await apiFetch<BannerRow[]>('/web/content/banners');
    return rows.map(mapBanner);
  } catch (error) {
    console.error('Error fetching banners:', error);
    return [];
  }
}

export interface MarketingPopupConfig {
  title: string;
  content: string;
  buttonText: string;
  buttonLink: string;
  backgroundColor: string;
  textColor: string;
  buttonColor: string;
  position: 'Center' | 'Bottom Right' | 'Bottom Left';
  delay: number;
  isEnabled: boolean;
}

interface MarketingPopupRow {
  title: string;
  content: string | null;
  button_text: string | null;
  button_link: string | null;
  background_color: string;
  text_color: string;
  button_color: string;
  position: 'center' | 'bottom_right' | 'bottom_left';
  delay: number;
}

const POSITION_MAP: Record<MarketingPopupRow['position'], MarketingPopupConfig['position']> = {
  center: 'Center',
  bottom_right: 'Bottom Right',
  bottom_left: 'Bottom Left',
};

export async function getMarketingPopupConfig(): Promise<MarketingPopupConfig | null> {
  try {
    const row = await apiFetch<MarketingPopupRow | null>('/web/content/marketing-popups');
    if (!row) return null;
    return {
      title: row.title,
      content: row.content || '',
      buttonText: row.button_text || '',
      buttonLink: row.button_link || '/',
      backgroundColor: row.background_color,
      textColor: row.text_color,
      buttonColor: row.button_color,
      position: POSITION_MAP[row.position] || 'Center',
      delay: (row.delay || 0) * 1000,
      isEnabled: true,
    };
  } catch (error) {
    console.error('Error fetching marketing popup config:', error);
    return null;
  }
}

// getSystemStatus/getServiceUptimeHistory intentionally NOT defined here:
// they now go through cofabri-api too (GET /web/content/status-feed, which
// proxies cofabri-core's own status API), but stay in src/lib/airtable.ts
// rather than moving here, to avoid a second migration on top of the
// data-source swap. See that file's header comment.
