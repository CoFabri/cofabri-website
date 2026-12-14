import React from 'react';
import { Metadata } from 'next';
import AppsPageContent from '@/components/marketing/AppsPageContent';
import { getApps, getRoadmapFeatures, getServices } from '@/lib/api-client';

export const metadata: Metadata = {
  title: 'Our Apps',
  description: 'Every app CoFabri builds, in one place — each one solves a single problem, none of them overlap.',
  openGraph: {
    title: 'Our Apps | CoFabri',
    description: 'Every app CoFabri builds, in one place — each one solves a single problem, none of them overlap.',
    url: 'https://cofabri.com/apps',
    images: [
      {
        url: 'https://files.cofabri.com/logos/cofabri/cofabri-og-image.png',
        width: 1200,
        height: 630,
        alt: 'CoFabri Apps Collection',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Our Apps | CoFabri',
    description: 'Every app CoFabri builds, in one place — each one solves a single problem, none of them overlap.',
    images: ['https://files.cofabri.com/logos/cofabri/cofabri-og-image.png'],
  },
  alternates: {
    canonical: '/apps',
  },
};

// getApps, not getMarketingApps: /apps is the one marketing page that lists MavenOS.
export default async function AppsPage() {
  const [apps, roadmap, services] = await Promise.all([getApps(), getRoadmapFeatures(), getServices()]);

  return (
    <div className="min-h-screen bg-background">
      <AppsPageContent initialApps={apps} initialRoadmap={roadmap} managedServices={services} />
    </div>
  );
}
