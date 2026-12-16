// Copy for cofabri.com/security. Approved text (Noah, Dec 11, 2026). State only
// facts that are true today: no protection claims, tool names, hostnames,
// certifications or incident details. page.test.tsx enforces this.
export const SECURITY_EMAIL = 'security@cofabri.com';

export const INTRO =
  "CoFabri builds software for small businesses and clinics. This page explains how to reach us about security and what we do and do not claim. Each product's own Security page has the product details, and the health products (Medoura, Praxis, RxBridge) point to this page for reporting.";

export const REPORT_ITEMS = [
  'What you found and where (the product and page or feature).',
  'The steps to see it.',
  'How to reach you.',
];

export const REPORT_NOTES = [
  'Do not include patient, customer or other people’s personal information in your email. If you accidentally accessed such information, stop, tell us you did, and do not copy or keep it.',
  'We read every report and reply when we can. We cannot promise a response time or a fix date.',
];

export const DO_ITEMS = [
  'Test only with your own account and your own data.',
  'Give us reasonable time to fix a problem before you share it publicly.',
  'Stop and tell us if you reach data that is not yours.',
];

export const DO_NOT_ITEMS = [
  'Access, change or delete other people’s data.',
  'Disrupt a service, run denial-of-service tests or send spam.',
  'Use social engineering, phishing or physical attacks against our people or vendors.',
];

export const NO_BOUNTY =
  'We do not run a bug bounty program and do not pay for reports. We are glad to say thanks in a reply.';

export const PROTECT =
  "Each product has its own Security page that says what that product does. Please read the one for the product you use. This page makes no claims about any product's protections.";

export const NOT_CLAIMED =
  'CoFabri does not claim a SOC 2 report, ISO 27001 certification, HIPAA certification or PCI certification, and does not claim an independent penetration test has been done. No system is free of vulnerabilities, unauthorized access, errors or outages.';

export const MORE_LINKS = [
  { name: 'Subprocessors', href: '/legal/subprocessors' },
  { name: 'Legal Documents', href: '/legal' },
  { name: 'Service Status', href: '/status' },
];
