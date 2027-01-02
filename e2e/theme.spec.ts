import { expect, test } from "./room";

test("light and dark follow the device, until someone chooses", async ({ room }) => {
  const h = await room.open();
  const theme = () => h.evaluate(() => document.documentElement.dataset.theme);
  await h.emulateMedia({ colorScheme: "dark" });
  await h.goto("/");
  expect(await theme()).toBe("dark");
  await h.emulateMedia({ colorScheme: "light" });
  await expect.poll(theme).toBe("light");
  await h.getByRole("button", { name: "Dark colours" }).click();
  await expect.poll(theme).toBe("dark");
  expect(await h.locator("meta[name=theme-color]").evaluateAll((all) => all.map((m) => m.getAttribute("content")))).toEqual(["#1d4a50", "#1d4a50"]);
  const pin = await room.host(h, "Winter night quiz");
  expect(await theme()).toBe("dark");
  // Before any script of the app itself has run.
  const early = await room.open();
  await early.route(/\.js/, (route) => route.abort());
  await early.goto(`/host/${pin}`);
  expect(await early.evaluate(() => document.documentElement.dataset.theme)).toBe("dark");
  await h.getByRole("button", { name: "Light colours" }).click();
  await expect.poll(theme).toBe("light");
  // Back to what the device likes, so it follows that again.
  await h.emulateMedia({ colorScheme: "dark" });
  await expect.poll(theme).toBe("dark");
});
