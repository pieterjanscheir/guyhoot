import { accessible, expect, start, test, write } from "./room";

// Colours are checked on the finished screen, not halfway through a fade.
test.use({ reducedMotion: "reduce" } as object);

const KINDS = "Smallest first\n+ Ant\n+ Owl\n+ Whale\n\nThis evening?\n?";

test("putting things in order, then a word cloud", async ({ room, browserName }) => {
  const h = await room.open();
  await write(h, "Kinds", KINDS);
  const pin = await room.host(h, "Kinds");
  const ann = await room.join(pin, "Ann");
  const bo = await room.join(pin, "Bo");
  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();

  // Everyone sees the same mixed list, and never the answer.
  await expect(h.getByRole("main").getByRole("listitem")).toHaveCount(3);
  const shown = await h.getByRole("main").getByRole("listitem").allInnerTexts();
  expect(shown.map((t) => t.trim())).not.toEqual(["Ant", "Owl", "Whale"]);
  const options = ann.locator("form").getByRole("button", { name: /Ant|Owl|Whale/ });
  await expect(options).toHaveCount(3);
  expect((await options.allInnerTexts()).map((t) => t.trim())).toEqual(shown.map((t) => t.trim()));

  const send = ann.getByRole("button", { name: "Send" });
  await ann.getByRole("button", { name: "Whale" }).click();
  await ann.getByRole("button", { name: "Ant" }).click();
  await expect(send).toBeDisabled();
  // Take one back, and the rest moves up.
  await ann.getByRole("button", { name: "Whale" }).click();
  await ann.getByRole("button", { name: "Owl" }).click();
  await ann.getByRole("button", { name: "Whale" }).click();
  await expect(ann.getByRole("button", { name: "Ant" })).toContainText("1");
  if (browserName === "chromium") await accessible(ann, "ordering");
  await send.click();
  for (const name of ["Whale", "Owl", "Ant"]) await bo.getByRole("button", { name }).click();
  await bo.getByRole("button", { name: "Send" }).click();
  await expect(ann.getByText("Spot on")).toBeVisible();
  await expect(bo.getByText("Ant → Owl → Whale")).toBeVisible();
  await expect(bo.getByText(/acorns behind Ann/)).toBeVisible();
  await expect(h.getByText("1 got it")).toBeVisible();
  if (browserName === "chromium") await accessible(h, "right order");

  await h.getByRole("button", { name: "Standings" }).click();
  await h.getByRole("button", { name: /Next/ }).click();
  await h.getByRole("button", { name: "Skip ahead" }).click();
  await ann.getByLabel("Your answer").fill("Cosy");
  await ann.getByRole("button", { name: "Send" }).click();
  // Nobody can copy: the big screen shows words only at the end.
  await expect(h.getByText("1 of 2 in")).toBeVisible();
  await expect(h.getByText("Cosy")).toHaveCount(0);
  await bo.getByLabel("Your answer").fill("cosy!");
  await bo.getByRole("button", { name: "Send" }).click();
  await expect(h.getByRole("list", { name: "Everyone's words" }).getByRole("listitem")).toHaveText(["Cosy, 2 times"]);
  await expect(ann.getByText("Thanks for your word")).toBeVisible();
  if (browserName === "chromium") await accessible(h, "word cloud");
});

test("extra time, a name from the dice, and answering with the keyboard", async ({ room }) => {
  const h = await room.open();
  await write(h, "Keys", "First?\n* yes\n- no\n! 10");
  const pin = await room.host(h, "Keys");
  const p = await room.phone();
  await p.goto(`/play/${pin}`);
  await p.getByRole("button", { name: "Pick a name for me" }).click();
  await expect(p.getByLabel("Your name")).not.toHaveValue("");
  await p.getByRole("button", { name: "Take a seat" }).click();
  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();
  await h.getByRole("button", { name: "+10 seconds" }).click();
  await expect(p.getByRole("timer")).toHaveText(/^(1[5-9]|20)$/);
  // The digit row of a Belgian keyboard types & é " without Shift.
  await p.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "&", code: "Digit1" })));
  await expect(p.getByText("Spot on")).toBeVisible();
  await expect(h.getByRole("button", { name: "+10 seconds" })).toHaveCount(0);
  // Space moves on, also right after a click on another button.
  await h.getByRole("button", { name: "Sound on" }).click();
  await h.keyboard.press("Space");
  await expect(h.getByText("rules the roost")).toBeVisible();
  await expect(h.getByRole("button", { name: "Sound off" })).toBeVisible();
});

test("practising alone, and once more what went wrong", async ({ room, browserName }) => {
  const h = await room.phone();
  await write(h, "Alone", "First?\n* yes\n- no\n\nSecond?\n~ 100 km\n\nThird?\n= owl");
  await h.goto("/library");
  await h.getByRole("listitem").filter({ hasText: "Alone" }).getByRole("link", { name: "Practise" }).click();
  await h.getByRole("button", { name: "yes" }).click();
  await expect(h.getByText("Spot on")).toBeVisible();
  await expect(h.getByRole("timer")).toHaveCount(0);
  await h.getByRole("button", { name: "Next question" }).click();
  await h.getByLabel("Your estimate").fill("300");
  await h.getByRole("button", { name: "Send" }).click();
  await expect(h.getByText("Right answer: 100 km")).toBeVisible();
  if (browserName === "chromium") await accessible(h, "practice result");
  await h.keyboard.press("Enter");
  await h.getByLabel("Your answer").fill("Owl");
  await h.getByRole("button", { name: "Send" }).click();
  await h.getByRole("button", { name: "See how you did" }).click();
  await expect(h.getByText("2 of 3")).toBeVisible();
  if (browserName === "chromium") await accessible(h, "practice end");
  await h.getByRole("button", { name: "Practise that one again" }).click();
  await expect(h.getByText("Question 1 of 1")).toBeVisible();
  await h.getByLabel("Your estimate").fill("105");
  await h.getByRole("button", { name: "Send" }).click();
  await h.getByRole("button", { name: "See how you did" }).click();
  await expect(h.getByText("1 of 1")).toBeVisible();
});

test("a slide between questions, in a game and in practice", async ({ room }) => {
  const h = await room.open();
  await write(h, "Rounds", "# Round one\n> Easy ones\n\nIs it?\ntrue");
  const pin = await room.host(h, "Rounds");
  const p = await room.join(pin, "Ann");
  await start(h);
  await expect(h.getByRole("heading", { name: "Round one" })).toBeVisible();
  await expect(h.getByText("Easy ones")).toBeVisible();
  await expect(p.getByText("Have a look at the big screen.")).toBeVisible();
  await accessible(p, "slide on a phone");
  await h.getByRole("button", { name: "Next", exact: true }).click();
  await h.getByRole("button", { name: "Skip ahead" }).click();
  await p.getByRole("button", { name: "True" }).click();
  await expect(p.getByText("Spot on")).toBeVisible();

  await p.goto("/library");
  await p.getByRole("listitem").filter({ hasText: "Rounds" }).first().getByRole("link", { name: "Practise" }).click();
  await expect(p.getByText("Easy ones")).toBeVisible();
  await p.getByRole("button", { name: "Next", exact: true }).click();
  await p.getByRole("button", { name: "False" }).click();
  await expect(p.getByText("Easy ones")).toHaveCount(0);
  await p.getByRole("button", { name: "See how you did" }).click();
  await expect(p.getByText("0 of 1")).toBeVisible();
});
