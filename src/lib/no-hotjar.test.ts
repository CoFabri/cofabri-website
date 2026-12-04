import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Hotjar was removed from cofabri.com: nothing may load it or allow it.
describe('no Hotjar', () => {
  it.each(['src/components/marketing/Analytics.tsx', 'next.config.js', 'README.md'])('%s does not mention it', (file) => {
    expect(readFileSync(join(process.cwd(), file), 'utf8')).not.toMatch(/hotjar|\bhj(id|sv)?\b/i);
  });

  it('keeps Google Analytics', () => {
    expect(readFileSync(join(process.cwd(), 'src/components/marketing/Analytics.tsx'), 'utf8')).toContain('G-65WM3H0FJ9');
  });
});
