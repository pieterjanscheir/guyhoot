import { expect, it } from "vitest";
import { MAX_NAME } from "./engine";
import { randomName } from "./names";

it("every name fits, and the next one is different", () => {
  for (const language of ["en", "nl"] as const)
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < 12; j++) {
      const rolls = [i / 12, j / 12];
      expect(randomName("", language, () => rolls.shift()!).length).toBeLessThanOrEqual(MAX_NAME);
    }
  let now = "";
  for (let i = 0; i < 500; i++) {
    const next = randomName(now);
    expect(next).not.toBe(now);
    now = next;
  }
});
