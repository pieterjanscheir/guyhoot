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

it("waits longer after every try, up to 2.4 seconds", async () => {
  vi.spyOn(Math, "random").mockReturnValue(0.5);
  const at: number[] = [];
  const start = Date.now();
  const result = expect(patiently(() => { at.push(Date.now() - start); return Promise.reject(new Error("busy")); }, () => true, 6)).rejects.toThrow("busy");
  await vi.runAllTimersAsync();
  await result;
  expect(at).toEqual([0, 300, 900, 1800, 3000, 4200]);
  vi.restoreAllMocks();
});
