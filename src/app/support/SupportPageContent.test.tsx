import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import SupportPageContent from './SupportPageContent';

vi.mock('@/components/marketing/Breadcrumbs', () => ({ default: () => null }));
vi.mock('@/components/marketing/PageHero', () => ({ default: () => null }));
vi.mock('@/components/marketing/SupportForm', () => ({ default: () => null }));
vi.mock('@/components/marketing/SupportChatGate', () => ({ default: () => null }));
vi.mock('@/components/marketing/RevealSection', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('./SupportIntro', () => ({ default: () => null }));

const html = () => renderToStaticMarkup(<SupportPageContent />);

describe('support page MavenOS line', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('shows the line while the form sends to MavenOS', () => {
    vi.stubEnv('SUPPORT_BACKEND', 'mavenos');
    expect(html()).toContain('href="https://mavenx.co/mavenos?ref=support"');
    expect(html()).toContain('Powered by MavenOS');
  });

  it('hides it when the form sends elsewhere', () => {
    vi.stubEnv('SUPPORT_BACKEND', 'core');
    expect(html()).not.toContain('Powered by MavenOS');
  });
});
