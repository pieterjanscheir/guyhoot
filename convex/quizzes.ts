import { ConvexError, v } from "convex/values";
import { sampleQuizzes } from "../src/lib/samples";
import { CHANGED_ELSEWHERE } from "../src/lib/quiz";
import type { Quiz } from "../src/lib/types";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { quizFields } from "./schema";

const MAX_QUIZZES = 200;

function toQuiz({ _id, _creationTime, owner, ...quiz }: Doc<"quizzes">): Quiz {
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
  args: { owner: v.string() },
  handler: async (ctx, { owner }) => {
    if (owner.length < 32) throw new ConvexError("Invalid owner.");
    if (await findOwner(ctx, owner)) return;
    await ctx.db.insert("owners", { key: owner });
    for (const quiz of sampleQuizzes) await ctx.db.insert("quizzes", { owner, ...quiz });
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
    if (quiz.questions.some((q) => q.image && !q.image.startsWith("https://")))
      throw new ConvexError("That picture was not uploaded properly.");
    const existing = await findQuiz(ctx, owner, quiz.id);
    if (existing && base !== undefined && existing.updatedAt > base) throw new ConvexError(CHANGED_ELSEWHERE);
    const updatedAt = Math.max(Date.now(), (existing?.updatedAt ?? 0) + 1);
    const doc = { owner, ...quiz, updatedAt };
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

export const remove = mutation({
  args: { owner: v.string(), id: v.string() },
  handler: async (ctx, { owner, id }) => {
    const quiz = await findQuiz(ctx, owner, id);
    if (quiz) await ctx.db.delete(quiz._id);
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
    if (!url) throw new ConvexError("That picture could not be found.");
    return url;
  },
});
