import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { patiently } from "./patience";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("tries again for trouble that passes, and not for a refusal", async () => {
  const run = vi.fn<() => Promise<string>>().mockRejectedValueOnce("busy").mockRejectedValueOnce("busy").mockResolvedValue("in");
  const result = patiently(run, (e) => e === "busy");
  await vi.runAllTimersAsync();
  expect(await result).toBe("in");
  expect(run).toHaveBeenCalledTimes(3);
  await expect(patiently(() => Promise.reject(new Error("no")), (e) => e === "busy")).rejects.toThrow("no");
});

it("gives up in the end", async () => {
  const run = vi.fn<() => Promise<string>>().mockRejectedValue(new Error("busy"));
  const result = expect(patiently(run, () => true, 3)).rejects.toThrow("busy");
  await vi.runAllTimersAsync();
  await result;
  expect(run).toHaveBeenCalledTimes(3);
});
