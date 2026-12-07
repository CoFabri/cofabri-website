import type { SubprocessorVendor } from '@/lib/api-client';

export interface SubprocessorGroup {
  key: string;
  title: string;
  vendors: { vendor: SubprocessorVendor; note: string | null }[];
}

const ALL_KEY = 'all-products';

/**
 * Groups the published vendors for the page: "Used By All Products" first, then one group per product, then
 * "Approved, Not In Use". A vendor that applies to every product is shown once, in the first group.
 */
export function groupSubprocessors(vendors: SubprocessorVendor[]): SubprocessorGroup[] {
  const inUse = vendors.filter((v) => v.status === 'in_use');
  const notInUse = vendors.filter((v) => v.status === 'approved_not_in_use');
  const groups: SubprocessorGroup[] = [];

  const all = inUse.filter((v) => v.allProducts);
  if (all.length) {
    groups.push({ key: ALL_KEY, title: 'Used By All Products', vendors: all.map((vendor) => ({ vendor, note: null })) });
  }

  const byApp = new Map<string, SubprocessorGroup>();
  for (const vendor of inUse) {
    for (const p of vendor.products) {
      let group = byApp.get(p.appId);
      if (!group) {
        group = { key: p.appId, title: p.appName, vendors: [] };
        byApp.set(p.appId, group);
      }
      group.vendors.push({ vendor, note: p.note });
    }
  }
  groups.push(...[...byApp.values()].sort((a, b) => a.title.localeCompare(b.title)));

  if (notInUse.length) {
    groups.push({
      key: 'approved-not-in-use',
      title: 'Approved, Not In Use',
      vendors: notInUse.map((vendor) => ({ vendor, note: null })),
    });
  }
  return groups;
}
