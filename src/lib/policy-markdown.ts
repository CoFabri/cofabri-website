import { Marked } from 'marked';

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// A leading slash is a same-site path only when not followed by `/` or `\` (`//x` and `/\x` leave the site).
const SAFE_HREF = /^(https?:|mailto:|\/(?![\/\\])|#)/i;
// Browsers strip tabs and newlines from URLs, so `/<TAB>/evil.com` would become `//evil.com` after the check.
// A real document link never contains whitespace or control characters, so refuse them outright.
const UNSAFE_HREF_CHARS = /[\u0000-\u0020\u007f]/;
const slug = (s: string) => s.toLowerCase().replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const decodeURIComponentSafe = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

// Anti-scraping: an address is written into the page as numeric character codes inside a marked span, so a plain
// text or regex scrape of the HTML does not find it. A small client piece (EmailLinks) turns each span into a mailto
// link after the page loads. The stored policy text is never changed; this happens only when the page is built.
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
const encodeChars = (s: string) => Array.from(s, (c) => `&#${c.codePointAt(0)};`).join('');
export const hideEmail = (address: string) => `<span class="obf-email" data-obf-email>${encodeChars(address)}</span>`;
export const hideEmailsInHtml = (html: string) =>
  html
    .split(/(<[^>]*>)/)
    .map((part) => (part.startsWith('<') ? part : part.replace(EMAIL, (m) => hideEmail(m))))
    .join('');

const policyMarked = new Marked({
  gfm: true,
  breaks: false,
  renderer: {
    html({ text }) {
      return escapeHtml(text);
    },
    image() {
      return '';
    },
    heading({ tokens, depth }) {
      const inner = this.parser.parseInline(tokens);
      const id = slug(inner.replace(/<[^>]+>/g, ''));
      return `<h${depth}${id ? ` id="${id}"` : ''}>${inner}</h${depth}>\n`;
    },
    link({ href, title, tokens }) {
      const text = this.parser.parseInline(tokens);
      if (!href || UNSAFE_HREF_CHARS.test(href) || !SAFE_HREF.test(href)) return text;
      const mail = /^mailto:([^?#]+)/i.exec(href);
      if (mail) return hideEmail(decodeURIComponentSafe(mail[1]));
      const external = /^https?:\/\//i.test(href);
      return `<a href="${escapeHtml(href)}"${title ? ` title="${escapeHtml(title)}"` : ''}${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${text}</a>`;
    },
  },
});

export function renderPolicyHtml(markdown: string): string {
  if (!markdown.trim()) return '';
  const tokens = policyMarked.lexer(markdown);
  // The reader page renders the policy title as the h1, so a leading level-1 heading would repeat it.
  const first = tokens.findIndex((t) => t.type !== 'space');
  if (first !== -1 && tokens[first].type === 'heading' && (tokens[first] as { depth: number }).depth === 1) {
    tokens.splice(first, 1);
  }
  return hideEmailsInHtml(policyMarked.parser(tokens));
}
