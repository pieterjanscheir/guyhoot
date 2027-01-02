import { accessible, expect, rules, start, test, write } from "./room";

test("a shared first place is settled by counting bubbles", async ({ room }) => {
  const h = await room.open();
  await write(h, "Tie", "Which one?\n* This\n- That");
  const pin = await room.host(h, "Tie");
  const ann = await room.join(pin, "Ann");
  const bo = await room.join(pin, "Bo");
  const cas = await room.join(pin, "Cas");
  await rules(h);
  await h.getByRole("button", { name: "Speed counts" }).click();
  await expect(h.getByRole("button", { name: "Speed does not count" })).toBeVisible();
  await h.getByRole("button", { name: "Remote control" }).click();
  const remote = await room.open({ width: 390, height: 760 });
  await remote.goto((await h.getByRole("link", { name: /Open the remote control/ }).getAttribute("href"))!);
  await expect(remote.getByRole("button", { name: "Start" })).toBeVisible();
  await h.getByRole("button", { name: "Done" }).click();
  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();
  await expect(remote.getByText("Tie-breaker")).toHaveCount(0);
  await ann.getByRole("button", { name: "This" }).click();
  await bo.getByRole("button", { name: "This" }).click();
  await cas.getByRole("button", { name: "That" }).click();

  // As close as each other, so once more, now from the remote control.
  for (const [guesses, by] of [[["50", "50"], h], [["1", "50"], remote]] as const) {
    if (by === remote) await expect(remote.getByText("Ann & Bo share first place. The closest guess wins.")).toBeVisible();
    await by.getByRole("button", { name: "Tie-breaker" }).click();
    await expect(h.getByText("Only for Ann & Bo")).toBeVisible();
    await expect(cas.getByRole("heading", { name: "Ann & Bo settle it. Look at the big screen." })).toBeVisible();
    await h.getByRole("button", { name: "Skip ahead" }).click();
    await expect(h.getByRole("main").locator("img")).toBeVisible();
    await expect(h.getByText("0 of 2 in")).toBeVisible();
    expect(await h.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    await h.waitForTimeout(600);
    await h.screenshot({ path: test.info().outputPath("tie.png") });
    await expect(cas.getByRole("button", { name: "Send" })).toHaveCount(0);
    await ann.getByLabel("Your estimate").fill(guesses[0]);
    await expect(ann.getByRole("button", { name: /Big Splash/ })).toHaveCount(0);
    await ann.getByRole("button", { name: "Send" }).click();
    await bo.getByLabel("Your estimate").fill(guesses[1]);
    await bo.getByRole("button", { name: "Send" }).click();
    await expect(h.getByText("Ann: ")).toBeVisible();
  }
  await expect(bo.getByText("+1 shell", { exact: true })).toBeVisible();
  await accessible(h, "a tie that is settled");
  await h.waitForTimeout(600);
  await h.screenshot({ path: test.info().outputPath("settled.png") });
  await expect(h.getByRole("button", { name: "Tie-breaker" })).toHaveCount(0);
  await expect(h.getByRole("button", { name: "Does not count" })).toHaveCount(0);
  await h.getByRole("button", { name: "Final results" }).click();
  await expect(h.getByRole("heading", { name: "Bo takes the crown" })).toBeVisible();
  await expect(cas.getByRole("heading", { name: "3rd" })).toBeVisible();
});
