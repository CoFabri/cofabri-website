import React from 'react';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowTopRightOnSquareIcon } from '@heroicons/react/24/outline';
import { getApp, getAppReleases, getKnowledgeBaseArticles, getRoadmapFeatures, getServices, isService } from '@/lib/api-client';
import { pickAppIntroArticles } from '@/lib/kb-links';
import { buildDescription } from '@/lib/meta-description';
import { getSystemStatus } from '@/lib/status-api';
import { actionHref, actionLabel, hasActiveRoadmap, isExternalAction, markPalette, pickReadableTextColor, statusExplainer, statusPillClasses } from '@/lib/app-display';
import { incidentDotClasses, matchAppIncident } from '@/lib/incident-display';
import { roadmapStatusPillClasses, formatRoadmapWhen } from '@/lib/roadmap-display';
import Breadcrumbs from '@/components/marketing/Breadcrumbs';
import JsonLd from '@/components/marketing/JsonLd';
import { buildSoftwareApplicationSchema } from '@/lib/structured-data';
import FamilyMark from '@/components/marketing/FamilyMark';
import CheckoutButtons from '@/components/marketing/CheckoutButtons';
import { hasFamilyMark } from '@/lib/family-marks';
import { brandClass, isComingSoon, resolveServiceContent } from '@/lib/services';
import BookCallButton from '@/components/marketing/BookCallButton';
import { servicesRunningOn } from '@/lib/services/runs-on';

interface AppDetailPageProps {
  params: Promise<{ id: string }>;
}

function formatDate(value?: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function hostname(url?: string): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url.startsWith('http') ? url : `https://${url}`).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export async function generateMetadata({ params }: AppDetailPageProps): Promise<Metadata> {
  const { id } = await params;
  const app = await getApp(id);

  if (!app || isService(app)) {
    return {
      title: 'App Not Found',
      description: 'The requested app could not be found.',
    };
  }

  const description = buildDescription(
    app.description,
    [[app.feature1, app.feature2, app.feature3].filter(Boolean).join('. '), app.category],
    `${app.name} — part of the CoFabri suite.`,
  );

  return {
    // Gathr's name alone is too short for search results.
    title: id === 'gathr' ? { absolute: 'Gathr: Group Scheduling and Attendance Tracking | CoFabri' } : app.name,
    description,
    alternates: {
      canonical: `/apps/${id}`,
    },
    openGraph: {
      title: `${app.name} | CoFabri`,
      description,
      url: `https://cofabri.com/apps/${id}`,
      images: [
        { url: 'https://files.cofabri.com/logos/cofabri/cofabri-og-image.png', width: 1200, height: 630, alt: 'CoFabri' },
      ],
    },
    twitter: {
      title: `${app.name} | CoFabri`,
      description,
      images: ['https://files.cofabri.com/logos/cofabri/cofabri-og-image.png'],
    },
  };
}

export default async function AppDetailPage({ params }: AppDetailPageProps) {
  const { id } = await params;
  const app = await getApp(id);

  // Services live under /services, not /apps.
  if (!app || isService(app)) {
    notFound();
  }

  const roadmapFeatures = await getRoadmapFeatures();
  const appFeatures = hasActiveRoadmap(app.status)
    ? roadmapFeatures.filter((f) => f.apps.some((linkedApp) => linkedApp.id === app.id))
    : [];
  // getRoadmapFeatures() and getAppReleases() below both read app_releases now --
  // this is that same release data filtered to "not yet released", the sibling
  // "shipped" list below is the same data filtered to "released".
  const roadmapItems = appFeatures.filter((f) => f.status !== 'Released' && f.status !== 'Cancelled').slice(0, 5);
  const shippedItems = hasActiveRoadmap(app.status) ? await getAppReleases(app.id) : [];
  const guides = pickAppIntroArticles(app.id, await getKnowledgeBaseArticles());
  const features = [app.feature1, app.feature2, app.feature3].filter((f): f is string => !!f);
  const linkedServices = servicesRunningOn(await getServices(), app.id);
  // Self-service checkout needs both links in apps.metadata.checkout; with either missing the buttons stay hidden.
  // TODO(checkout): no checkout links are stored in Core yet (CoFabri CRM and others), so none show today.
  const checkout = app.checkout?.monthly && app.checkout?.annual ? { monthly: app.checkout.monthly, annual: app.checkout.annual } : null;

  // Only fully live apps get a status dot — an uptime signal reads as noise
  // (or actively misleading) on something still in development or beta.
  const showStatusDot = app.status === 'Live' || app.status === 'Active';
  const statusIncident = showStatusDot ? matchAppIncident(app.id, await getSystemStatus()) : undefined;

  const meta = (
    [
      { k: 'Category', v: app.category },
      { k: 'Status', v: app.status },
      { k: 'Launched', v: formatDate(app.launchDate) },
      { k: 'Latest release', v: formatDate(app.releaseDate) },
      // Don't point visitors at a live URL for something still in development —
      // showStatusDot uses the same live/active check for the same reason.
      { k: 'Website', v: showStatusDot ? hostname(app.url) : undefined },
    ] as { k: string; v: string | undefined }[]
  ).filter((row): row is { k: string; v: string } => !!row.v);

  return (
    <div className={`min-h-screen bg-background ${brandClass(app.id)}`}>
      <JsonLd
        data={buildSoftwareApplicationSchema({
          id: app.id,
          name: app.name,
          description: app.description,
          // Same rule as the Website row: only point at the app's own domain once it is live.
          appUrl: showStatusDot ? app.url : undefined,
          category: app.category,
        })}
      />
      <div className="mx-auto max-w-[1200px] px-6 pt-9 pb-24 sm:px-10">
        <div className="mb-14">
          <Breadcrumbs items={[{ name: 'Apps', href: '/apps' }, { name: app.name, href: `/apps/${app.id}` }]} />
        </div>

        <div className="grid grid-cols-1 items-start gap-14 lg:grid-cols-[1fr_460px] lg:gap-20">
          <div>
            <div className="mb-5 flex items-center gap-3.5">
              {hasFamilyMark(app.id) ? (
                <FamilyMark appId={app.id} size={56} />
              ) : app.faviconUrl ? (
                <div className="relative h-11 w-11 flex-shrink-0 overflow-hidden rounded-lg border border-border bg-secondary">
                  <Image src={app.faviconUrl} alt="" fill className="object-contain" />
                </div>
              ) : (
                <div
                  className={
                    app.primaryColor
                      ? 'flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg text-[19px] font-semibold'
                      : `flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg text-[19px] font-semibold ${markPalette(app.id)}`
                  }
                  style={app.primaryColor ? { backgroundColor: app.primaryColor, color: pickReadableTextColor(app.primaryColor) } : undefined}
                >
                  {app.name.charAt(0).toUpperCase()}
                </div>
              )}
              <h1 className="m-0 text-[40px] font-semibold leading-[1.03] tracking-[-0.035em] text-foreground sm:text-[56px]">
                {app.name}
              </h1>
            </div>
            <div className="mb-5 flex flex-wrap items-center gap-3">
              <span className={`rounded-full px-2.5 py-1.5 text-xs font-semibold ${statusPillClasses(app.status)}`}>
                {app.status}
              </span>
              {app.category && (
                <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-muted">{app.category}</span>
              )}
              {showStatusDot && (
                <Link
                  href="/status"
                  title={`System status: ${statusIncident ? statusIncident.publicStatus : 'Operational'}`}
                  aria-label={`System status: ${statusIncident ? statusIncident.publicStatus : 'Operational'}`}
                  className="inline-flex h-2.5 w-2.5 rounded-full ring-1 ring-border ring-offset-2 ring-offset-background transition-opacity hover:opacity-70"
                >
                  <span className={`h-full w-full rounded-full ${statusIncident ? incidentDotClasses(statusIncident.publicStatus) : 'bg-success'}`} />
                </Link>
              )}
            </div>
            {app.description && (
              <p className="mt-5 max-w-[520px] text-lg leading-[1.55] text-ink-muted sm:text-xl">{app.description}</p>
            )}
            {statusExplainer(app.status) && (
              <p className="mt-3 max-w-[520px] text-sm leading-[1.5] text-ink-muted">{statusExplainer(app.status)}</p>
            )}
            {checkout && (
              <div className="mt-8">
                <CheckoutButtons monthly={checkout.monthly} annual={checkout.annual} />
              </div>
            )}
            <div className={`mt-8 flex flex-wrap gap-3 ${checkout ? 'hidden' : ''}`}>
              <Link
                href={actionHref(app)}
                target={isExternalAction(app) ? '_blank' : undefined}
                rel={isExternalAction(app) ? 'noopener noreferrer' : undefined}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-[26px] py-3.5 text-base font-semibold text-primary-foreground transition-opacity hover:opacity-90"
                style={app.primaryColor ? { backgroundColor: app.primaryColor, color: pickReadableTextColor(app.primaryColor) } : undefined}
              >
                {actionLabel(app)} {isExternalAction(app) && <ArrowTopRightOnSquareIcon className="h-4 w-4" />}
              </Link>
              <Link
                href="/apps"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong px-[26px] py-3.5 text-base font-semibold text-foreground transition-colors hover:bg-muted"
              >
                All Apps
              </Link>
            </div>
          </div>

          {meta.length > 0 && (
            <div className="w-full overflow-hidden rounded-lg border border-border">
              {meta.map((row) => (
                <div
                  key={row.k}
                  className="flex items-center justify-between gap-6 border-b border-border px-5 py-[15px] last:border-b-0"
                >
                  <span className="text-sm text-ink-muted">{row.k}</span>
                  <span className="font-mono text-[13px] text-ink-body">{row.v}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {features.length > 0 && (
          <div className="mt-[88px] grid grid-cols-1 gap-10 lg:grid-cols-[320px_1fr] lg:gap-20">
            <h2 className="m-0 text-[32px] font-semibold leading-[1.15] tracking-[-0.025em] text-foreground">
              What it does
            </h2>
            <div>
              {features.map((f, i) => (
                <div key={f} className="grid grid-cols-[48px_1fr] gap-6 border-t border-border py-[26px] first:border-t-0 first:pt-0">
                  <span className="pt-1 font-mono text-xs text-ink-muted">{String(i + 1).padStart(2, '0')}</span>
                  <p className="m-0 max-w-[520px] text-base leading-[1.6] text-ink-muted">{f}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {linkedServices.map((service) => {
          // `appBands` has a line per app; `appBand` is about the service's primary app (CRM). Otherwise a plain line.
          const content = resolveServiceContent(service);
          const line = content?.appBands?.[app.id] ?? (service.linkedAppId === app.id ? content?.appBand : undefined);
          return (
            <div
              key={service.id}
              className="mt-12 flex flex-col gap-5 rounded-lg border border-border bg-surface-sunken p-6 sm:flex-row sm:items-center sm:gap-6 sm:p-8"
            >
              <FamilyMark appId={service.id} size={56} />
              <div className="min-w-0 flex-1">
                <h2 className="m-0 p-0 text-xl font-semibold leading-snug tracking-[-0.02em] text-foreground">Want us to run this for you?</h2>
                <p className="mt-1.5 max-w-[560px] text-[15px] leading-[1.55] text-ink-muted">{line ?? `${service.name} is a service from the CoFabri team that runs on ${app.name}.`}</p>
              </div>
              {/* The button takes the service's own accent (Marketing's orange), not the app page's. */}
              <div className={`flex flex-col gap-3 sm:items-end ${brandClass(service.id)}`}>
                {!isComingSoon(service) && (
                  <BookCallButton service={{ id: service.id, name: service.name }} className="w-full sm:w-auto">
                    Book a Call
                  </BookCallButton>
                )}
                <Link href={`/services/${service.id}`} className="whitespace-nowrap text-[15px] font-semibold text-brand-text hover:underline">
                  See {service.name} →
                </Link>
              </div>
            </div>
          );
        })}

        {shippedItems.length > 0 && (
          <div className="relative mt-[88px] grid grid-cols-1 gap-10 overflow-hidden lg:grid-cols-[320px_1fr] lg:gap-20">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={app.faviconUrl ?? `/logos/${app.id}/${app.id}-icon.svg`}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 right-6 h-40 w-40 rounded-[48px] object-contain opacity-[0.055]"
            />
            <div className="relative">
              <h2 className="m-0 text-[32px] font-semibold leading-[1.15] tracking-[-0.025em] text-foreground">
                Recently shipped
              </h2>
              <Link
                href={`/changelog?app=${encodeURIComponent(app.id)}`}
                className="mt-4 inline-block border-b border-ink-disabled pb-0.5 text-[15px] font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
              >
                All {app.name} releases →
              </Link>
            </div>
            <div className="relative">
              {shippedItems.map((release) => (
                <div key={`${release.releasedDate}-${release.name}`} className="border-t border-border py-5 first:border-t-0 first:pt-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                    <span className="text-[17px] font-medium text-foreground">{release.name}</span>
                    <span className="font-mono text-xs text-ink-muted">{formatDate(release.releasedDate)}</span>
                  </div>
                  {release.description && (
                    <p className="m-0 mt-2 max-w-[520px] text-sm leading-[1.6] text-ink-muted">{release.description}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {roadmapItems.length > 0 && (
          <div className="mt-[88px] grid grid-cols-1 gap-10 lg:grid-cols-[320px_1fr] lg:gap-20">
            <div>
              <h2 className="m-0 text-[32px] font-semibold leading-[1.15] tracking-[-0.025em] text-foreground">
                On the roadmap
              </h2>
              <Link
                href={`/roadmaps?app=${encodeURIComponent(app.id)}`}
                className="mt-4 inline-block border-b border-ink-disabled pb-0.5 text-[15px] font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
              >
                All {app.name} items →
              </Link>
            </div>
            <div>
              {roadmapItems.map((item) => (
                <div
                  key={item.id}
                  className="grid grid-cols-[90px_1fr_auto] items-baseline gap-6 border-t border-border py-5 first:border-t-0 first:pt-0 sm:grid-cols-[110px_1fr_130px]"
                >
                  <span className="font-mono text-xs text-ink-muted">{formatRoadmapWhen(item)}</span>
                  <span className="text-[17px] font-medium text-foreground">{item.name}</span>
                  <span
                    className={`justify-self-start rounded-full px-2.5 py-1 text-xs font-semibold sm:justify-self-end ${roadmapStatusPillClasses(item.status)}`}
                  >
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {guides.length > 0 && (
          <div className="mt-[88px] grid grid-cols-1 gap-10 lg:grid-cols-[320px_1fr] lg:gap-20">
            <h2 className="m-0 text-[32px] font-semibold leading-[1.15] tracking-[-0.025em] text-foreground">
              Knowledge base
            </h2>
            <ul className="m-0 list-none p-0">
              {guides.map((guide) => (
                <li key={guide.slug} className="border-t border-border py-4 first:border-t-0 first:pt-0">
                  <Link
                    href={`/knowledge-base/${guide.slug}`}
                    className="text-[17px] font-medium text-foreground transition-colors hover:text-primary"
                  >
                    {guide.title} →
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
