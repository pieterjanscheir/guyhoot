import type { NextConfig } from "next";

const config: NextConfig = {
  env: { NEXT_PUBLIC_VERSION: process.env.VERCEL_GIT_COMMIT_SHA ?? "" },
};
export default config;
