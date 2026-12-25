import { expect, it } from "vitest";
import { accepts } from "./cheers";

it("passes on a reaction between questions, not too often", () => {
  expect((["lobby", "ready", "question", "reveal", "standings", "finished"] as const).map((phase) => accepts(phase, 0, undefined, 0))).toEqual([true, false, false, true, true, true]);
  expect(accepts("reveal", 0, 1000, 2499)).toBe(false);
  expect(accepts("reveal", 0, 1000, 2500)).toBe(true);
  for (const kind of [-1, 5, 0.5, NaN]) expect(accepts("reveal", kind, undefined, 0), String(kind)).toBe(false);
});
