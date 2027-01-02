import { expect, it } from "vitest";
import { pickTheme, themeScript } from "./theme";

it("goes by the choice, then by the device", () => {
  expect([pickTheme("light", true), pickTheme("dark", false), pickTheme(null, true), pickTheme(null, false), pickTheme("pink", true)])
    .toEqual(["light", "dark", "dark", "light", "dark"]);
});

it("does the same before the page is drawn", () => {
  const run = (chosen: string | null, matches: boolean) => {
    const dataset: Record<string, string> = {};
    new Function("document", "localStorage", "matchMedia", themeScript)({ documentElement: { dataset } }, { getItem: () => chosen }, () => ({ matches }));
    return dataset.theme;
  };
  expect([run("light", true), run(null, true), run(null, false)]).toEqual(["light", "dark", "light"]);
});
