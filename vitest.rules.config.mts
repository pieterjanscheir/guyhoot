import { configDefaults, mergeConfig } from "vitest/config";
import base from "./vitest.config.mts";

/**
 * For planted mistakes in the rules: without the random games on the server, which would all be played
 * again for each mistake, and without the translations, which are looked up in the source itself.
 */
export default mergeConfig(base, { test: { exclude: [...configDefaults.exclude, "convex/{chaos,twins}.test.ts", "src/lib/i18n.test.ts"] } });
