import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

// Security response headers applied to every route.
// Mitigates MITRE ATT&CK T1539 (session cookie theft via XSS/clickjacking) and
// T1190 (public-facing app); aligns with NIST CSF PR.IR-01 / CIS Control 4.
//
// Content-Security-Policy is rolled out in two layers:
//   1. ENFORCED: directives that cannot break a page (no framing, no plugins,
//      no <base> hijack, forms only post to this origin).
//   2. REPORT-ONLY: the full allowlist of script/connect/frame/img origins.
//      Browsers log violations to the console without blocking, so the list
//      can be checked against real use (checkout, Realtime, Sentry) before it
//      is enforced. Inline scripts still need a nonce before 'unsafe-inline'
//      can be dropped.
const supabaseOrigin = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "").origin;
  } catch {
    return "https://*.supabase.co";
  }
})();
const supabaseRealtime = supabaseOrigin.replace(/^https:/, "wss:");

// form-action stays report-only: a card 3-D Secure challenge may post a form
// to the issuing bank.
const enforcedCsp = [
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
].join("; ");

const reportOnlyCsp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://sdk.mercadopago.com https://*.mercadopago.com https://*.mlstatic.com",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabaseOrigin} https://*.mercadopago.com https://*.mlstatic.com https://*.mercadolibre.com`,
  "font-src 'self' data:",
  `media-src 'self' data: blob: ${supabaseOrigin}`,
  `connect-src 'self' ${supabaseOrigin} ${supabaseRealtime} https://*.mercadopago.com https://*.mercadolibre.com https://*.mlstatic.com https://*.sentry.io`,
  "frame-src 'self' https://*.mercadopago.com https://*.mercadolibre.com https://*.mlstatic.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: enforcedCsp,
  },
  {
    key: "Content-Security-Policy-Report-Only",
    value: reportOnlyCsp,
  },
  {
    // Force HTTPS for 2 years, including subdomains (HSTS preload-ready).
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    // Block the app from being framed (clickjacking).
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    // Prevent MIME-type sniffing.
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    // Limit referrer leakage to other origins.
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    // Disable browser features the app does not use (Google Meet runs off-site).
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
];

const nextConfig: NextConfig = {
  // Remove the "X-Powered-By: Next.js" fingerprint header.
  poweredByHeader: false,
  // Memoises components at build time, so hand-written useMemo/useCallback
  // are no longer needed for render performance.
  reactCompiler: true,
  // Link href and router.push are checked against the real routes at build time.
  typedRoutes: true,
  experimental: {
    serverActions: {
      // Default is 1MB; the activity PDF import sends the file through a
      // server action (FormData). The action re-validates size server-side.
      bodySizeLimit: "10mb",
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

// Uploads source maps so Sentry shows original file and line. It only uploads
// when SENTRY_AUTH_TOKEN, SENTRY_ORG and SENTRY_PROJECT are set; without them
// the build is unchanged.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  silent: !process.env.CI,
  sourcemaps: { deleteSourcemapsAfterUpload: true },
  telemetry: false,
});
