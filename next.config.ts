import type { NextConfig } from "next";

const config: NextConfig = {
  env: { NEXT_PUBLIC_VERSION: process.env.VERCEL_GIT_COMMIT_SHA ?? "" },
  // See src/lib/backend/index.ts.
  turbopack: process.env.NEXT_PUBLIC_CONVEX_URL ? { resolveAlias: { "@/lib/backend": "./src/lib/backend/remote.ts" } } : {},
};
export default config;
