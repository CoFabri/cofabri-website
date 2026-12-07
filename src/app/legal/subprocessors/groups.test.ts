import { describe, it, expect } from 'vitest';
import type { SubprocessorVendor } from '@/lib/api-client';
import { groupSubprocessors } from './groups';

const v = (over: Partial<SubprocessorVendor>): SubprocessorVendor => ({
  id: over.name ?? 'x',
  name: 'X',
  legalName: null,
  purpose: 'p',
  status: 'in_use',
  allProducts: false,
  listUrl: null,
  products: [],
  ...over,
});

describe('groupSubprocessors', () => {
  it('shows all-product vendors once, then per product, then approved-not-in-use', () => {
    const groups = groupSubprocessors([
      v({ name: 'Supabase', allProducts: true }),
      v({ name: 'Anthropic', products: [{ appId: 'medoura', appName: 'Medoura', note: null }, { appId: 'gathr', appName: 'Gathr', note: null }] }),
      v({ name: 'OpenAI', status: 'approved_not_in_use' }),
    ]);
    expect(groups.map((g) => g.title)).toEqual(['Used By All Products', 'Gathr', 'Medoura', 'Approved, Not In Use']);
    expect(groups[0].vendors.map((x) => x.vendor.name)).toEqual(['Supabase']);
  });

  it('returns no groups for an empty list', () => {
    expect(groupSubprocessors([])).toEqual([]);
  });
});
