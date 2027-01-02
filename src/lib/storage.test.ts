import { afterEach, expect, it, vi } from "vitest";
import { device, isBlocked, parsed, tab } from "./storage";

afterEach(() => vi.unstubAllGlobals());

const works = () => {
  const kept = new Map<string, string>();
  return { kept, getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) };
};

it("uses the storage of the browser", () => {
  const [forAll, forTab] = [works(), works()];
  vi.stubGlobal("localStorage", forAll);
  vi.stubGlobal("sessionStorage", forTab);
  device.setItem("a", "1");
  tab.setItem("a", "2");
  expect([forAll.kept.get("a"), forTab.kept.get("a"), device.getItem("a"), tab.getItem("a"), device.getItem("b")]).toEqual(["1", "2", "1", "2", null]);
  device.removeItem("a");
  expect([forAll.kept.size, device.getItem("a"), isBlocked()]).toEqual([0, null, false]);
});

it("remembers what does not fit until there is room again", () => {
  const full = { ...works(), getItem: () => "old", setItem: () => { throw new Error("full"); } };
  vi.stubGlobal("localStorage", full);
  device.setItem("a", "new");
  expect([device.getItem("a"), device.getItem("b")]).toEqual(["new", "old"]);
  const roomy = works();
  vi.stubGlobal("localStorage", roomy);
  device.setItem("a", "newer");
  roomy.kept.set("a", "from another tab");
  expect(device.getItem("a")).toBe("from another tab");
});

it("goes on without any storage", () => {
  vi.stubGlobal("localStorage", new Proxy({}, { get: () => { throw new Error("SecurityError"); } }));
  expect([device.getItem("a"), isBlocked()]).toEqual([null, true]);
  device.setItem("a", "1");
  expect(device.getItem("a")).toBe("1");
  device.removeItem("a");
  expect(device.getItem("a")).toBeNull();
});

it("takes damaged data for nothing", () => {
  expect([parsed(null), parsed("{\"a\":"), parsed("{\"a\":1}")]).toEqual([null, null, { a: 1 }]);
});
