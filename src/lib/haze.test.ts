import { expect, it } from "vitest";
import { haze } from "./haze";

it("goes from hidden to sharp, never back", () => {
  expect(haze(-500, 20)).toBe(48);
  expect(haze(0, 20)).toBe(48);
  expect(haze(8_000, 20)).toBe(12);
  expect(haze(16_000, 20)).toBe(0);
  expect(haze(60_000, 20)).toBe(0);
  for (let ms = 0; ms < 20_000; ms += 250) expect(haze(ms + 250, 20)).toBeLessThanOrEqual(haze(ms, 20));
});
