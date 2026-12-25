/**
 * Where the data lives. This is the version that keeps everything in this browser.
 * With NEXT_PUBLIC_CONVEX_URL set, next.config.ts puts `remote.ts` in its place, so
 * phones never load the one they do not use. Both export the same names.
 * Queries return undefined while loading and null when there is nothing.
 */
import type * as local from "./local";
import type * as remote from "./remote";

export * from "./local";

/** Does not compile when the two differ. */
type _Same<Remote extends typeof local = typeof remote> = Remote;
