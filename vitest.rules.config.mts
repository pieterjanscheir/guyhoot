import { configDefaults, mergeConfig } from "vitest/config";
import base from "./vitest.config.mts";

/** For planted mistakes in the rules: without the random games on the server, which would all be played again for each mistake. */
export default mergeConfig(base, { test: { exclude: [...configDefaults.exclude, "convex/{chaos,twins}.test.ts"] } });
