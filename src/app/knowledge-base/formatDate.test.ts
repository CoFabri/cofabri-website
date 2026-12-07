import { afterEach, describe, expect, it } from 'vitest';
import { formatDate } from './KnowledgeBaseContent';

const originalTz = process.env.TZ;

afterEach(() => {
  if (originalTz === undefined) delete process.env.TZ;
  else process.env.TZ = originalTz;
});

describe('knowledge base formatDate', () => {
  // Server (UTC) and browser (any zone) must print the same day, or hydration fails (React #418).
  it.each(['UTC', 'America/Los_Angeles', 'Pacific/Auckland'])('prints the UTC day in %s', (tz) => {
    process.env.TZ = tz;
    expect(formatDate('2026-11-01T02:30:00Z')).toBe('Nov 1, 2026');
    expect(formatDate('2026-10-15T23:30:00Z')).toBe('Oct 15, 2026');
  });

  it('returns an empty string for an invalid date', () => {
    expect(formatDate('nope')).toBe('');
  });
});
