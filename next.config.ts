import type { NextConfig } from "next";

// Baseline hardening headers for every route. Deliberate omissions:
// - Content-Security-Policy: the in-browser AI stack (transformers.js /
//   onnxruntime) loads WASM and model files from CDNs and uses blob: URLs;
//   a strict CSP needs its own tested allowlist before it can ship.
// - Cross-Origin-Embedder-Policy: require-corp would break those same
//   cross-origin model downloads.
const securityHeaders = [
  // Clickjacking: the app is never meant to be framed.
  { key: "X-Frame-Options", value: "DENY" },
  // MIME sniffing: browsers must respect the declared content type.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Referrers: full URL same-origin, origin only when crossing origins.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Device APIs this app never uses stay off (no getUserMedia/geo/payment).
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), browsing-topics=()" },
  // HTTPS for two years (no preload: that is a one-way domain commitment).
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  // Cross-origin isolation: no window.opener leaks to other origins.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // Legacy plug-in surfaces and Flash-era cross-domain policies stay closed.
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
