import { v } from "convex/values";
import { expect, it } from "vitest";
import { misfits } from "./contract.mjs";

type Shape = Parameters<typeof misfits>[0];
const shape = (validator: unknown) => (validator as { json: Shape }).json;
const compare = (old: unknown, now: unknown) => misfits(shape(old), shape(now), "x");

it("lets a version take more than before", () => {
  expect(compare(v.object({ a: v.id("games"), b: v.literal("x"), c: v.literal(1), d: v.literal(true) }), v.object({ a: v.string(), b: v.string(), c: v.number(), d: v.boolean() }))).toEqual([]);
  expect(compare(v.literal("1"), v.number())).toEqual(["x: was literal, is number"]);
  const old = v.object({ pin: v.string(), kind: v.union(v.literal("a"), v.literal("b")), list: v.array(v.number()) });
  const now = v.object({ pin: v.string(), kind: v.union(v.literal("c"), v.literal("b"), v.literal("a")), list: v.array(v.union(v.number(), v.null())), extra: v.optional(v.string()) });
  expect(compare(old, old)).toEqual([]);
  expect(compare(old, now)).toEqual([]);
  expect(compare(v.object({ pin: v.string() }), v.object({ pin: v.optional(v.any()) }))).toEqual([]);
});

it("names everything an older phone or an older game would break on", () => {
  const field = (one: unknown) => v.object({ f: one as ReturnType<typeof v.string> });
  expect(compare(field(v.string()), v.object({}))).toEqual(["x.f: is gone"]);
  expect(compare(v.object({}), field(v.string()))).toEqual(["x.f: is new and has to be there"]);
  expect(compare(field(v.optional(v.string())), field(v.string()))).toEqual(["x.f: may no longer be absent"]);
  expect(compare(field(v.string()), field(v.number()))).toEqual(["x.f: was string, is number"]);
  expect(compare(v.array(field(v.string())), v.array(field(v.null())))).toEqual(["x[].f: was string, is null"]);
  expect(compare(v.union(v.literal("a"), v.literal("b")), v.union(v.literal("a"), v.literal("c")))).toEqual(['x: no longer takes "b"']);
  expect(compare(v.union(v.string(), v.null()), v.string())).toEqual(["x: was null, is string"]);
  expect(compare(v.id("games"), v.id("players"))).toEqual(["x: points to another table"]);
  expect(compare(v.record(v.string(), v.number()), v.record(v.string(), v.string()))).toEqual(["x value: was number, is string"]);
});
