import { NextRequest, NextResponse } from "next/server";

// Per-request Content-Security-Policy with a nonce — the official Next.js
// pattern (nextjs.org/docs/app/guides/content-security-policy). Next.js
// extracts 'nonce-…' from the request's CSP header and attaches it to its
// framework scripts, bundles and inline styles automatically, but only while
// rendering dynamically — so src/app/layout.tsx awaits connection().
// Static optimization is traded for a real script-src: injected inline
// scripts and event handlers cannot run without the per-request nonce.
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'",
    // 'wasm-unsafe-eval' lets ONNX Runtime compile WebAssembly for the
    // in-browser AI models. React needs 'unsafe-eval' for debugging in
    // development only (per the Next.js CSP docs).
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
    // React inline style attributes are used throughout the workspace UI.
    "style-src 'self' 'unsafe-inline'",
    // Same-origin APIs plus the Hugging Face CDN that transformers.js and
    // Kokoro download model weights from (apex + CDN redirect hosts).
    // jsdelivr is the documented fallback for ONNX Runtime binaries.
    // ws: is the dev-server HMR socket.
    `connect-src 'self' https://huggingface.co https://*.huggingface.co https://*.hf.co https://cdn.jsdelivr.net${isDev ? " ws:" : ""}`,
    // Asset library images (same origin), attachment previews (data:), and
    // blob: previews from file picks.
    "img-src 'self' data: blob:",
    "font-src 'self'",
    // Generated voiceovers are played from blob: URLs; saved audio is same-origin.
    "media-src 'self' blob:",
    // transformers.js builds its inference workers from blob: URLs.
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join(" ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      // Same matcher as the Next.js docs: skip APIs, built assets and
      // prefetches — they are never rendered as documents.
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
