import { expect, it } from "vitest";
import { bubbles } from "./bubbles";
import { hash } from "./hash";

// Phones and the server may run different versions for a while, and must agree on the order of the options.
it("stays the same from version to version", () => {
  expect(["", "a", "b", "123456:q1:a"].map(hash)).toMatchInlineSnapshot(`
    [
      535972289,
      71043421,
      1123089192,
      4199116931,
    ]
  `);
  expect([bubbles("123456:1").count, hash(bubbles("123456:1").image)]).toMatchInlineSnapshot(`
    [
      37,
      2222448173,
    ]
  `);
});
