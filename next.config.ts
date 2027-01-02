import type { NextConfig } from "next";

const server = process.env.NEXT_PUBLIC_CONVEX_URL ? new URL(process.env.NEXT_PUBLIC_CONVEX_URL).origin : "";

/**
 * What a page may load and talk to, so a hole somewhere cannot send a library
 * elsewhere, and no other site can put ours in a frame and steer the clicks.
 * Scripts in the page itself stay allowed: a code per visit would mean building
 * every page again and again on the server.
 */
const policy = {
  "default-src": "'self'",
  "script-src": `'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src": "'self' 'unsafe-inline'",
  // A quiz from a file may have pictures on another Convex server.
  "img-src": `'self' data: blob: https://*.convex.cloud ${server}`,
  "media-src": `'self' data: blob: https://*.convex.cloud ${server}`,
  "connect-src": `'self' data: blob: ${server} ${server.replace(/^http/, "ws")}`,
  "object-src": "'none'",
  "base-uri": "'none'",
  "form-action": "'self'",
  "frame-ancestors": "'none'",
};

const config: NextConfig = {
  headers: async () => [{
    source: "/:path*",
    headers: [
      { key: "Content-Security-Policy", value: Object.entries(policy).map(([what, from]) => `${what} ${from.trim()}`).join("; ") },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ],
  }],
  poweredByHeader: false,
  env: { NEXT_PUBLIC_VERSION: process.env.VERCEL_GIT_COMMIT_SHA ?? "" },
  // See src/lib/backend/index.ts.
  turbopack: process.env.NEXT_PUBLIC_CONVEX_URL ? { resolveAlias: { "@/lib/backend": "./src/lib/backend/remote.ts" } } : {},
};
export default config;
