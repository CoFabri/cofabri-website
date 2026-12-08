import { Suspense } from 'react';
import { CoreLoader } from '@/components/ui/core-loader';
import { getApps, getPolicies, getSubprocessors } from '@/lib/api-client';
import { buildHubLayout } from '@/lib/legal-hub';
import LegalDocumentsContent from './LegalDocumentsContent';
import { metadata } from './metadata';

// Export metadata
export { metadata };

export default async function LegalDocumentsPage() {
  // getApps, not getMarketingApps: a developers-only app (MavenOS) still has legal documents to name.
  // Every helper swallows API failures, so /legal still renders with whatever is available.
  const [policies, apps, subprocessors] = await Promise.all([
    getPolicies(),
    getApps().catch(() => []),
    getSubprocessors().catch(() => null),
  ]);
  const layout = buildHubLayout({ policies, apps, subprocessorsPublished: !!subprocessors });
  const groups = layout.cofabri ? [layout.cofabri, ...layout.groups] : layout.groups;

  return (
    <Suspense fallback={
      <div className="min-h-screen bg-background flex items-center justify-center">
        <CoreLoader size={52} />
      </div>
    }>
      <LegalDocumentsContent groups={groups} cofabriLive={layout.cofabriLive} />
    </Suspense>
  );
}
