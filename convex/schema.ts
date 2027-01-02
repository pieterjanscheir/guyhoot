import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const quizFields = {
  id: v.string(),
  title: v.string(),
  description: v.string(),
  emoji: v.string(),
  updatedAt: v.number(),
  questions: v.array(
    v.object({
      id: v.string(),
      type: v.union(v.literal("choice"), v.literal("boolean"), v.literal("text"), v.literal("poll"), v.literal("estimate"), v.literal("order"), v.literal("cloud"), v.literal("pin"), v.literal("slide")),
      prompt: v.string(),
      image: v.optional(v.string()),
      slow: v.optional(v.boolean()),
      clip: v.optional(v.string()),
      off: v.optional(v.boolean()),
      among: v.optional(v.array(v.string())),
      seconds: v.number(),
      double: v.boolean(),
      options: v.array(v.object({ id: v.string(), text: v.string(), image: v.optional(v.string()) })),
      correct: v.array(v.string()),
      accepted: v.array(v.string()),
      target: v.optional(v.number()),
      unit: v.optional(v.string()),
      spot: v.optional(v.object({ x: v.number(), y: v.number(), r: v.number(), ratio: v.number() })),
      note: v.optional(v.string()),
      minutes: v.optional(v.number()),
      cue: v.optional(v.string()),
    }),
  ),
};

export const look = v.object({ body: v.number(), eyes: v.number(), hat: v.number() });

export default defineSchema({
  /** One row per browser that has been here. The key is a secret, see src/lib/backend/remote.ts. */
  owners: defineTable({ key: v.string() }).index("by_key", ["key"]),

  quizzes: defineTable({
    owner: v.string(),
    /** Part of the link that lets others copy this quiz. Absent when it is not shared. */
    share: v.optional(v.string()),
    /** After this moment the list under the link takes no more scores. */
    closes: v.optional(v.number()),
    ...quizFields,
  })
    .index("by_owner", ["owner", "id"])
    .index("by_share", ["share"]),

  /** People who played a shared quiz alone. See src/lib/scores.ts. */
  scores: defineTable({
    share: v.string(),
    /** Secret of the browser that played. */
    player: v.string(),
    name: v.string(),
    look,
    right: v.number(),
    total: v.number(),
    at: v.number(),
  }).index("by_share", ["share"]),

  games: defineTable({
    owner: v.string(),
    pin: v.string(),
    /** Snapshot, so editing a quiz never disturbs a running game. */
    quiz: v.object(quizFields),
    phase: v.union(
      v.literal("lobby"),
      v.literal("ready"),
      v.literal("question"),
      v.literal("reveal"),
      v.literal("standings"),
      v.literal("finished"),
    ),
    index: v.number(),
    phaseStartedAt: v.number(),
    phaseEndsAt: v.union(v.number(), v.null()),
    locked: v.boolean(),
    teams: v.optional(v.number()),
    together: v.optional(v.boolean()),
    auto: v.optional(v.boolean()),
    length: v.optional(v.number()),
    shuffled: v.optional(v.boolean()),
    calm: v.optional(v.boolean()),
    roomy: v.optional(v.boolean()),
    dice: v.optional(v.boolean()),
    again: v.optional(v.string()),
    unshuffled: v.optional(v.array(v.object({ id: v.string(), options: v.array(v.string()) }))),
    apart: v.optional(v.boolean()),
    remote: v.optional(v.string()),
    remoteCode: v.optional(v.string()),
    remoteCodeAt: v.optional(v.number()),
    nextPin: v.optional(v.string()),
    closedAt: v.optional(v.array(v.number())),
    closestAt: v.optional(v.array(v.number())),
    createdAt: v.number(),
  })
    .index("by_pin", ["pin"])
    .index("by_owner", ["owner", "createdAt"])
    .index("by_created", ["createdAt"]),

  players: defineTable({
    game: v.id("games"),
    /** Secret of the player's phone. Only the host and that phone ever see it. */
    id: v.string(),
    name: v.string(),
    look,
    bot: v.boolean(),
    team: v.optional(v.number()),
    score: v.number(),
    streak: v.number(),
    bestStreak: v.number(),
    streakBefore: v.optional(v.number()),
    bestBefore: v.optional(v.number()),
    correctCount: v.number(),
    correctMs: v.number(),
    bigHootOn: v.union(v.string(), v.null()),
    previousRank: v.union(v.number(), v.null()),
    joinedAt: v.number(),
  }).index("by_game", ["game", "id"]),

  /** Whose game it is, in a few bytes. The game itself holds the whole quiz, which is a lot to read for each answer. */
  hosts: defineTable({ pin: v.string(), owner: v.string(), game: v.id("games") }).index("by_pin", ["pin"]),

  /** The latest reaction of each player. Apart from players, so phones do not reload for it. */
  cheers: defineTable({ game: v.id("games"), player: v.string(), kind: v.number(), at: v.number() })
    .index("by_game", ["game", "player"]),

  /** What a player thought of it afterwards. Also apart, for the same reason. */
  opinions: defineTable({ game: v.id("games"), player: v.string(), opinion: v.number() })
    .index("by_game", ["game", "player"]),

  answers: defineTable({
    game: v.id("games"),
    question: v.string(),
    player: v.string(),
    choices: v.array(v.string()),
    text: v.string(),
    bigHoot: v.boolean(),
    ms: v.number(),
    correct: v.union(v.boolean(), v.null()),
    points: v.union(v.number(), v.null()),
    before: v.optional(v.object({ points: v.number(), bestStreak: v.number() })),
  })
    .index("by_question", ["game", "question", "player"])
    .index("by_player", ["game", "player"]),
});
