/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED. To regenerate, run `npx convex dev`.
 * @module
 */
import type * as crons from "../crons.js";
import type * as games from "../games.js";
import type * as quizzes from "../quizzes.js";
import type { ApiFromModules, FilterApi, FunctionReference } from "convex/server";

declare const fullApi: ApiFromModules<{
  crons: typeof crons;
  games: typeof games;
  quizzes: typeof quizzes;
}>;
export declare const api: FilterApi<typeof fullApi, FunctionReference<any, "public">>;
export declare const internal: FilterApi<typeof fullApi, FunctionReference<any, "internal">>;
