import { Suspense } from 'react';
import { Metadata } from 'next';
import { CoreLoader } from '@/components/ui/core-loader';
import RoadmapsContent from './RoadmapsContent';
import { getMarketingApps, getRoadmapFeatures } from '@/lib/api-client';
import { hasActiveRoadmap } from '@/lib/app-display';
import { isRoadmapVisible } from '@/lib/roadmap-display';

export const metadata: Metadata = {
  title: { absolute: "CoFabri Roadmap | What's Next, In Progress, and Released" },
  description: "See what's shipping next across the CoFabri suite, what's in progress, and what's been released — updated as it changes.",
  keywords: ['product roadmap', 'release notes', 'changelog', 'upcoming features'],
  alternates: {
    canonical: '/roadmaps',
  },
  openGraph: {
    title: 'Roadmap | CoFabri',
    description: "See what's shipping next across the CoFabri suite, what's in progress, and what's been released.",
    url: 'https://cofabri.com/roadmaps',
    images: [
      {
        url: 'https://files.cofabri.com/logos/cofabri/cofabri-og-image.png',
        width: 1200,
        height: 630,
        alt: 'CoFabri',
      },
    ],
  },
  twitter: {
    title: 'Roadmap | CoFabri',
    description: "See what's shipping next across the CoFabri suite, what's in progress, and what's been released.",
    images: ['https://files.cofabri.com/logos/cofabri/cofabri-og-image.png'],
  },
};

export default async function RoadmapsPage() {
  const [allFeatures, apps] = await Promise.all([getRoadmapFeatures(), getMarketingApps()]);
  const appNames = Object.fromEntries(apps.map((a) => [a.id, a.name]));
  const notifyApps = apps.map((a) => ({ id: a.id, name: a.name }));
  const appMarks = Object.fromEntries(apps.filter((a) => a.faviconUrl).map((a) => [a.id, a.faviconUrl as string]));
  // An app with no row in getMarketingApps() (retired apps are dropped from that
  // endpoint entirely) or a recognized-but-inactive status shouldn't clutter
  // the public roadmap with commitments for a product no one's working on.
  // An app-less item is allowed through (e.g. an early-stage initiative that
  // hasn't been onboarded as a formal app yet) UNLESS it claims to already be
  // Released — a shipped thing should always trace back to a real, active
  // app; an app-less "Released" item is exactly how stale entries (old
  // "CoFabri Website"/"CertiFi Central" rows) stayed visible indefinitely on
  // /changelog.
  const activeAppIds = new Set(apps.filter((a) => hasActiveRoadmap(a.status)).map((a) => a.id));
  // Cancelled excluded here too -- a cancelled release isn't "on the roadmap".
  const features = allFeatures.filter((f) => isRoadmapVisible(f, activeAppIds));

  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background">
          <CoreLoader size={52} />
        </div>
      }
    >
      <RoadmapsContent
        initialFeatures={features}
        initialAppNames={appNames}
        initialActiveAppIds={Array.from(activeAppIds)}
        notifyApps={notifyApps}
        appMarks={appMarks}
      />
    </Suspense>
  );
}
