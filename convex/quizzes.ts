import { ConvexError, v } from "convex/values";
import { startQuizzes } from "../src/lib/ready-made";
import { CHANGED_ELSEWHERE, forOthers, reasonable } from "../src/lib/quiz";
import type { Quiz } from "../src/lib/types";
import type { Doc } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { addScore as ranked, cleanScore, LIST_CLOSED, possibleDeadline, publicScores, sameLine } from "../src/lib/scores";
import { look, quizFields } from "./schema";

const MAX_QUIZZES = 200;
/** Where storage puts pictures: online, or on a developer's own machine. */
const STORED = /^(https:\/\/|http:\/\/127\.0\.0\.1:\d+\/)/;
/** Our own pictures and clips stay well below this. */
export const MAX_UPLOAD = 2_000_000;
const MONTH = 30 * 24 * 60 * 60 * 1000;

/** What the owner wrote, without what the server keeps next to it. */
export function toQuiz({ _id, _creationTime, owner, share, closes, ...quiz }: Doc<"quizzes">): Quiz {
  return quiz;
}

export const findQuiz = (ctx: QueryCtx, owner: string, id: string) =>
  ctx.db
    .query("quizzes")
    .withIndex("by_owner", (q) => q.eq("owner", owner).eq("id", id))
    .unique();

const findOwner = (ctx: QueryCtx, key: string) =>
  ctx.db.query("owners").withIndex("by_key", (q) => q.eq("key", key)).unique();

/** null means this owner is unknown; the client then calls `seed`. */
export const list = query({
  args: { owner: v.string() },
  handler: async (ctx, { owner }) => {
    if (!(await findOwner(ctx, owner))) return null;
    const quizzes = await ctx.db
      .query("quizzes")
      .withIndex("by_owner", (q) => q.eq("owner", owner))
      .take(MAX_QUIZZES);
    return quizzes.map(toQuiz).sort((a, b) => b.updatedAt - a.updatedAt);
  },
});

export const get = query({
  args: { owner: v.string(), id: v.string() },
  handler: async (ctx, { owner, id }) => {
    const quiz = await findQuiz(ctx, owner, id);
    return quiz && toQuiz(quiz);
  },
});

export const seed = mutation({
  args: { owner: v.string(), language: v.optional(v.union(v.literal("en"), v.literal("nl"))) },
  handler: async (ctx, { owner, language = "en" }) => {
    if (owner.length < 32 || owner.length > 64) throw new ConvexError("Invalid owner.");
    if (await findOwner(ctx, owner)) return;
    await ctx.db.insert("owners", { key: owner });
    for (const quiz of startQuizzes(language)) await ctx.db.insert("quizzes", { owner, ...quiz });
  },
});

export const save = mutation({
  args: {
    owner: v.string(),
    quiz: v.object(quizFields),
    /** The `updatedAt` this edit started from. Without it the last save wins. */
    base: v.optional(v.number()),
  },
  handler: async (ctx, { owner, quiz, base }) => {
    if (!(await findOwner(ctx, owner))) throw new ConvexError("Open your quizzes first.");
    if (quiz.questions.length > 100) throw new ConvexError("A quiz can have 100 questions at most.");
    if (quiz.questions.flatMap((q) => [q.clip, q.image, ...q.options.map((o) => o.image)]).some((url) => url && !STORED.test(url)))
      throw new ConvexError("That picture or sound was not uploaded properly.");
    if (!reasonable(quiz)) throw new ConvexError("This quiz is too large.");
    const existing = await findQuiz(ctx, owner, quiz.id);
    if (existing && base !== undefined && existing.updatedAt > base) throw new ConvexError(CHANGED_ELSEWHERE);
    const updatedAt = Math.max(Date.now(), (existing?.updatedAt ?? 0) + 1);
    const doc = { owner, share: existing?.share, closes: existing?.closes, ...quiz, updatedAt };
    if (existing) {
      await ctx.db.replace(existing._id, doc);
      return updatedAt;
    }
    const all = await ctx.db
      .query("quizzes")
      .withIndex("by_owner", (q) => q.eq("owner", owner))
      .take(MAX_QUIZZES);
    if (all.length >= MAX_QUIZZES) throw new ConvexError("Your library is full. Delete a quiz first.");
    await ctx.db.insert("quizzes", doc);
    return updatedAt;
  },
});

const findShared = (ctx: QueryCtx, share: string) =>
  ctx.db.query("quizzes").withIndex("by_share", (q) => q.eq("share", share)).unique();

const loadScores = (ctx: QueryCtx, code: string) =>
  ctx.db.query("scores").withIndex("by_share", (q) => q.eq("share", code)).collect();

async function forgetScores(ctx: MutationCtx, code: string) {
  for (const row of await loadScores(ctx, code)) await ctx.db.delete(row._id);
}

/** For anyone with the link. */
export const scores = query({
  args: { share: v.string() },
  handler: async (ctx, { share: code }) => publicScores(await loadScores(ctx, code)),
});

export const addScore = mutation({
  args: { share: v.string(), player: v.string(), name: v.string(), look, right: v.number(), total: v.number() },
  handler: async (ctx, { share: code, player, ...score }) => {
    const clean = cleanScore(score);
    if (!clean || !/^[0-9a-f]{24}$/.test(player)) throw new ConvexError("That score cannot be right.");
    const quiz = await findShared(ctx, code);
    if (!quiz) throw new ConvexError("This quiz is not shared any more.");
    if (quiz.closes !== undefined && quiz.closes <= Date.now()) throw new ConvexError(LIST_CLOSED);
    const before = await loadScores(ctx, code);
    const entry = { share: code, player, ...clean, at: Date.now() };
    const after = ranked(before, entry);
    if (after === before) return;
    for (const row of before) if (!after.includes(row)) await ctx.db.delete(row._id);
    if (after.includes(entry)) await ctx.db.insert("scores", entry);
  },
});

/** The owner of the quiz takes a rude or invented name off the list. */
export const removeScore = mutation({
  args: { owner: v.string(), share: v.string(), name: v.string(), right: v.number(), total: v.number() },
  handler: async (ctx, { owner, share: code, ...line }) => {
    if ((await findShared(ctx, code))?.owner !== owner) throw new ConvexError("This quiz is not shared any more.");
    for (const row of await loadScores(ctx, code)) if (sameLine(row, line)) await ctx.db.delete(row._id);
  },
});

/** For anyone with the link. Null when there is no deadline. */
export const closes = query({
  args: { share: v.string() },
  handler: async (ctx, { share: code }) => (await findShared(ctx, code))?.closes ?? null,
});

export const setCloses = mutation({
  args: { owner: v.string(), id: v.string(), at: v.union(v.number(), v.null()) },
  handler: async (ctx, { owner, id, at }) => {
    const quiz = await findQuiz(ctx, owner, id);
    if (!quiz?.share) throw new ConvexError("This quiz is not shared any more.");
    if (at !== null && !possibleDeadline(at, Date.now())) throw new ConvexError("Pick a day in the next month.");
    await ctx.db.patch(quiz._id, { closes: at ?? undefined });
  },
});

/** Names are not kept longer than a month. */
export const cleanUp = internalMutation({
  args: {},
  handler: async (ctx) => {
    const old = await ctx.db.query("scores").withIndex("by_creation_time", (q) => q.lt("_creationTime", Date.now() - MONTH)).take(500);
    for (const row of old) await ctx.db.delete(row._id);
    if (old.length === 500) await ctx.scheduler.runAfter(0, internal.quizzes.cleanUp, {});
  },
});

/** Gives the quiz a link, or the one it already has. The caller proposes it, made with real randomness. */
export const share = mutation({
  args: { owner: v.string(), id: v.string(), proposal: v.string() },
  handler: async (ctx, { owner, id, proposal }) => {
    const quiz = await findQuiz(ctx, owner, id);
    if (!quiz) throw new ConvexError("That quiz no longer exists.");
    if (quiz.share) return quiz.share;
    if (!/^[0-9a-f]{24}$/.test(proposal) || (await findShared(ctx, proposal))) throw new ConvexError("Try sharing again.");
    await ctx.db.patch(quiz._id, { share: proposal });
    return proposal;
  },
});

export const unshare = mutation({
  args: { owner: v.string(), id: v.string() },
  handler: async (ctx, { owner, id }) => {
    const quiz = await findQuiz(ctx, owner, id);
    if (!quiz?.share) return;
    await forgetScores(ctx, quiz.share);
    await ctx.db.patch(quiz._id, { share: undefined, closes: undefined });
  },
});

/** Kept apart from `list`: what that returns is sent back by `save`, which accepts nothing extra. */
export const sharedIds = query({
  args: { owner: v.string() },
  handler: async (ctx, { owner }) => {
    const quizzes = await ctx.db.query("quizzes").withIndex("by_owner", (q) => q.eq("owner", owner)).take(MAX_QUIZZES);
    return quizzes.filter((q) => q.share).map((q) => q.id);
  },
});

/** For anyone with the link. Includes the answers: it is meant for the next host. */
export const shared = query({
  args: { share: v.string() },
  handler: async (ctx, { share: code }) => {
    const quiz = await findShared(ctx, code);
    return quiz && forOthers(toQuiz(quiz));
  },
});

export const remove = mutation({
  args: { owner: v.string(), id: v.string() },
  handler: async (ctx, { owner, id }) => {
    const quiz = await findQuiz(ctx, owner, id);
    if (!quiz) return;
    if (quiz.share) await forgetScores(ctx, quiz.share);
    await ctx.db.delete(quiz._id);
  },
});

export const uploadUrl = mutation({
  args: { owner: v.string() },
  handler: async (ctx, { owner }) => {
    if (!(await findOwner(ctx, owner))) throw new ConvexError("Open your quizzes first.");
    return ctx.storage.generateUploadUrl();
  },
});

export const imageUrl = mutation({
  args: { owner: v.string(), storageId: v.id("_storage") },
  handler: async (ctx, { owner, storageId }) => {
    if (!(await findOwner(ctx, owner))) throw new ConvexError("Open your quizzes first.");
    const url = await ctx.storage.getUrl(storageId);
    if (!url) throw new ConvexError("That picture or sound could not be found.");
    const file = await ctx.db.system.get(storageId);
    if (file!.size <= MAX_UPLOAD) return url;
    // Throwing would undo the delete.
    await ctx.storage.delete(storageId);
    return null;
  },
});
