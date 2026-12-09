'use client';

import { useEffect } from 'react';

/**
 * Turns every address that renderPolicyHtml wrote as character codes (span[data-obf-email]) into a mailto link once the
 * page has loaded. Without scripts the address still shows as text; it just is not clickable.
 */
export default function EmailLinks() {
  useEffect(() => {
    document.querySelectorAll<HTMLElement>('span[data-obf-email]').forEach((el) => {
      const address = el.textContent?.trim();
      if (!address || el.querySelector('a')) return;
      const a = document.createElement('a');
      a.href = `mailto:${address}`;
      a.textContent = address;
      el.replaceChildren(a);
    });
  }, []);
  return null;
}
