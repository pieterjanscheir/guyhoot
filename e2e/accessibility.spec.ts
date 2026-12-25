import { accessible, end, expect, start, test } from "./room";

for (const colorScheme of ["light", "dark"] as const) test.describe(colorScheme, () => {
  test.use({ reducedMotion: "reduce", colorScheme } as object);

  test("every screen, on a phone and on the big screen", async ({ room, browserName }) => {
    test.skip(browserName !== "chromium", "The rules are the same in every browser.");
    test.setTimeout(90_000);
    const h = await room.open();
    await h.goto("/");
    await accessible(h, "front page");
    await h.goto("/nowhere");
    await accessible(h, "page that does not exist");
    await h.goto("/library");
    await expect(h.getByRole("link", { name: "Edit" }).first()).toBeVisible();
    await accessible(h, "library");
    await h.getByRole("link", { name: "Edit" }).first().click();
    await expect(h.getByLabel("Quiz title")).toBeVisible();
    await accessible(h, "editor");
    const pin = await room.host(h, "Belgium, more or less");
    const p = await room.phone();
    await p.goto(`/play/${pin}`);
    await p.getByLabel("Your name").fill("Sixteen chars ok");
    await accessible(p, "joining");
    await p.getByRole("button", { name: "Take a seat" }).click();
    await expect(p.getByText("You’re in")).toBeVisible();
    await accessible(p, "phone in the lobby");
    await accessible(h, "lobby");
    await start(h);
    await h.getByRole("button", { name: "Skip ahead" }).click();
    await expect(p.getByRole("button", { name: "Three" })).toBeVisible();
    await accessible(p, "answering");
    await p.getByRole("button", { name: /Big Splash/ }).click();
    await accessible(p, "answering with a Big Splash");
    await accessible(h, "question");
    await p.getByRole("button", { name: "Three" }).click();
    await expect(h.getByRole("button", { name: "Standings" })).toBeVisible();
    await accessible(p, "result");
    await accessible(h, "reveal");
    await h.getByRole("button", { name: "Standings" }).click();
    await expect(h.getByRole("button", { name: "Standings" })).toHaveCount(0);
    await accessible(h, "standings");
    await end(h);
    await expect(h.getByText("takes the crown")).toBeVisible();
    await accessible(h, "final screen");
    await accessible(p, "phone at the end");
  });
});
