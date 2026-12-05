// Full-page Content Security Policy, enforced. Every third-party origin the
// site's own code loads is listed; blocked requests are logged by
// /api/csp-report, so check those Vercel logs after adding any new third
// party (including turning on the HighLevel widget). 'unsafe-inline' is still
// needed for Next's inline bootstrap scripts and the inline gtag snippet
// until the site moves to nonces.
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://challenges.cloudflare.com https://widgets.leadconnectorhq.com https://*.leadconnectorhq.com https://*.msgsndr.com https://va.vercel-scripts.com https://vercel.live",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://*.leadconnectorhq.com",
  "font-src 'self' data: https://fonts.gstatic.com https://*.leadconnectorhq.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' https:",
  "connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.g.doubleclick.net https://www.googletagmanager.com https://challenges.cloudflare.com https://*.leadconnectorhq.com wss://*.leadconnectorhq.com https://*.msgsndr.com https://va.vercel-scripts.com https://vercel.live wss://ws-us3.pusher.com",
  "frame-src 'self' https://challenges.cloudflare.com https://*.leadconnectorhq.com https://vercel.live",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
  'report-uri /api/csp-report',
].join('; ');

// /preview is left framable, as before.
const previewSecurityPolicy = contentSecurityPolicy.replace("frame-ancestors 'self'; ", '');

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    // Only the hosts the site really loads images from: brand assets and app
    // logos on files.cofabri.com, team/author photos in the Core Supabase
    // project's public storage. Anything else 400s at /_next/image instead of
    // turning the optimizer into an open proxy. Add a host here if a new
    // image source shows up broken.
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'files.cofabri.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'iwpgwnapxuhpsdndvsrv.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
    ],
    // 75 is the default; 90 is used for small avatar photos where softness shows.
    qualities: [75, 90],
    minimumCacheTTL: 60,
    // Off: next/image serves .svg sources as-is (unoptimized) instead of
    // passing them through the optimizer.
    dangerouslyAllowSVG: false,
    contentDispositionType: 'attachment',
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
  async redirects() {
    return [
      {
        source: '/team',
        destination: '/about',
        permanent: true,
      },
      {
        source: '/partners',
        destination: '/co-build',
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // No includeSubDomains/preload: other *.cofabri.com hosts are run
          // outside this project. Vercel already sends this for its domains;
          // this makes it explicit on every response.
          { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
          {
            // Microphone is left alone so the HighLevel chat widget can
            // keep any voice-message feature it offers.
            key: 'Permissions-Policy',
            value: 'camera=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
          },
        ],
      },
      {
        // Full-page CSP for HTML pages (see contentSecurityPolicy above), and
        // framing by cofabri.com only. /api is left out: the status widgets
        // send their own CSP and are meant to be embedded on other sites.
        source: '/((?!api/|api$|preview/|preview$).*)',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
        ],
      },
      {
        source: '/preview/:path*',
        headers: [{ key: 'Content-Security-Policy', value: previewSecurityPolicy }],
      },
      {
        source: '/api/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate, max-age=0',
          },
          {
            key: 'Pragma',
            value: 'no-cache',
          },
          {
            key: 'Expires',
            value: '0',
          },
        ],
      },
      {
        source: '/preview/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate, max-age=0',
          },
          {
            key: 'Pragma',
            value: 'no-cache',
          },
          {
            key: 'Expires',
            value: '0',
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig; 