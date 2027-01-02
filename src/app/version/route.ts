import { VERSION } from "@/lib/version";

/** Made once during the build, so asking for it runs nothing. */
export const dynamic = "force-static";
export const GET = () => new Response(VERSION);
