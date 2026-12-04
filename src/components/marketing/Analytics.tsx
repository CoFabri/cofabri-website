'use client';

import Script from 'next/script';
import { useEffect, useState } from 'react';

export default function Analytics() {
  const [consent, setConsent] = useState<boolean | null>(null);

  useEffect(() => {
    // Check for existing consent cookie
    const consentCookie = document.cookie
      .split('; ')
      .find(row => row.startsWith('analytics-consent='));
    
    if (consentCookie) {
      const consentValue = consentCookie.split('=')[1];
      // eslint-disable-next-line react-hooks/set-state-in-effect -- document.cookie is only available client-side; this must run after mount for SSR/hydration safety
      setConsent(consentValue === 'accepted');
    }
  }, []);

  // Only load analytics if consent is explicitly given
  if (consent !== true) {
    return null;
  }

  return (
    <>
      {/* Google Analytics 4 */}
      <Script
        src="https://www.googletagmanager.com/gtag/js?id=G-65WM3H0FJ9"
        strategy="afterInteractive"
      />
      <Script id="google-analytics" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', 'G-65WM3H0FJ9', {
            page_title: document.title,
            page_location: window.location.href,
          });
        `}
      </Script>
    </>
  );
} 