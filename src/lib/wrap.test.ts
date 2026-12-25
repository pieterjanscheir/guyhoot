import { expect, it } from "vitest";
import { wrap } from "./wrap";

/** Every letter as wide as half its height. */
const measure = (text: string, size: number) => (text.length * size) / 2;

it("breaks a headline into lines, and makes it smaller only when it has to", () => {
  expect(wrap("Ann takes the crown", 1000, 2, 80, measure)).toEqual({ size: 80, rows: ["Ann takes the crown"] });
  expect(wrap("Ann takes  the crown", 500, 2, 80, measure)).toEqual({ size: 80, rows: ["Ann takes", "the crown"] });
  const long = wrap("Ann, Bo and Maximiliaan share the crown", 500, 2, 80, measure);
  expect(long.rows).toHaveLength(2);
  expect(long.rows.join(" ")).toBe("Ann, Bo and Maximiliaan share the crown");
  expect(long.size).toBeLessThan(80);
  expect(measure(long.rows[0]!, long.size)).toBeLessThanOrEqual(500);
});

it("stops shrinking when it can no longer be read", () => {
  expect(wrap("x".repeat(500), 100, 1, 40, measure)).toEqual({ size: 24, rows: ["x".repeat(500)] });
  expect(wrap(`1. ${"W".repeat(16)}`, 100, 1, 40, measure).rows).toEqual([`1. ${"W".repeat(16)}`]);
  expect(wrap("aaaaaa bbbbbb cccccc", 80, 2, 40, measure).rows).toEqual(["aaaaaa", "bbbbbb cccccc"]);
  expect(wrap("", 100, 1, 40, measure)).toEqual({ size: 40, rows: [""] });
});
