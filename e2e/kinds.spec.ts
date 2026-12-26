import { readFileSync } from "node:fs";
import { accessible, end, expect, rules, start, test, write } from "./room";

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
  await expect(bo.getByText("Partly right")).toBeVisible();
  await expect(bo.getByText("+33 shells")).toBeVisible();
  await expect(bo.getByText("Ant → Owl → Whale")).toBeVisible();
  await expect(bo.getByText(/shells behind Ann/)).toBeVisible();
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
  await h.getByRole("button", { name: /^Cosy/ }).click();
  await expect(h.getByText("Cosy")).toHaveCount(0);
  await h.reload();
  await expect(h.getByRole("list", { name: "Everyone's words" })).toBeAttached();
  await expect(h.getByText("Cosy")).toHaveCount(0);
  await h.getByRole("button", { name: "Final results" }).click();
  await bo.getByText("The one you missed").click();
  await expect(bo.getByText("You said: Whale > Owl > Ant")).toBeVisible();
  if (browserName === "chromium") await accessible(bo, "what you missed");
  await expect(ann.getByText("You finished")).toBeVisible();
  await expect(ann.getByText("you missed")).toHaveCount(0);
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
  await expect(h.getByRole("button", { name: "Final results" })).toBeEnabled();
  await h.keyboard.press("Space");
  await expect(h.getByText("takes the crown")).toBeVisible();
  await expect(h.getByRole("button", { name: "Sound off" })).toBeVisible();
});

test("learning with flashcards", async ({ room }) => {
  const h = await room.phone();
  await write(h, "Cards", "Capital?\n* Brussels\n- Ghent\n\nFavourite?\n- Red\n- Blue\n\nSmall to large?\n+ Ant\n+ Mole\n+ Zebra\n> True story");
  await h.goto("/library");
  await h.getByRole("listitem").filter({ hasText: "Cards" }).first().getByRole("link", { name: "Practise" }).click();
  await h.getByRole("button", { name: "Flashcards" }).click();
  await expect(h.getByText("2 cards to go")).toBeVisible();
  await expect(h.getByRole("listitem")).toHaveText(["Brussels", "Ghent"]);
  const turn = h.getByRole("button", { name: "Turn over" });
  const knew = h.getByRole("button", { name: "Knew it" });
  // A second tap in the same place does nothing.
  await turn.dblclick({ position: { x: 300, y: 20 } });
  await expect(knew).toBeEnabled();
  await accessible(h, "a flashcard");
  await h.getByRole("button", { name: "Not yet" }).click();
  // Not in the order that is the answer.
  await expect(h.getByRole("listitem")).toHaveCount(3);
  expect(await h.getByRole("listitem").allTextContents()).not.toEqual(["Ant", "Mole", "Zebra"]);
  await expect(turn).toBeEnabled();
  await h.keyboard.press("Enter");
  await expect(h.getByText("Ant → Mole → Zebra")).toBeVisible();
  await expect(h.getByText("True story")).toBeVisible();
  await expect(knew).toBeEnabled();
  await h.keyboard.press("Enter");
  await expect(h.getByRole("heading", { name: "Capital?" })).toBeVisible();
  // Looking at the questions or a reload does not start over.
  await h.getByRole("button", { name: "Questions" }).click();
  await expect(h.getByRole("button", { name: "Brussels" })).toBeVisible();
  await h.getByRole("button", { name: "Flashcards" }).click();
  await h.reload();
  await expect(h.getByText("1 card to go")).toBeVisible();
  await turn.click();
  await knew.click();
  await expect(h.getByRole("heading", { name: "You know them all" })).toBeFocused();
  await expect(h.getByText("1 of 2 at the first try")).toBeVisible();
  await h.getByRole("button", { name: "Only the hard ones again" }).click();
  await expect(h.getByText("1 card to go")).toBeVisible();
  await turn.click();
  await knew.click();
  await expect(h.getByText("1 of 1 at the first try")).toBeVisible();
});

test("what is typed when the time runs out goes along", async ({ room }) => {
  const h = await room.open();
  await write(h, "Late", "Capital?\n= Brussels\n! 10\n\nBoth?\n* One\n* Two\n- Three");
  const pin = await room.host(h, "Late");
  const [a, b] = [await room.join(pin, "Ann"), await room.join(pin, "Bo")];
  await start(h);
  await a.getByLabel("Your answer").fill("brussels");
  await expect(a.getByText("Spot on")).toBeVisible({ timeout: 15_000 });
  await expect(b.getByText("Time flew by")).toBeVisible();
  for (let i = 0; i < 2; i++) await h.locator("[data-next]").click();
  await a.getByRole("button", { name: "One" }).click();
  await a.getByRole("button", { name: "Send" }).click();
  await b.getByRole("button", { name: "Three" }).click();
  await b.getByRole("button", { name: "Send" }).click();
  await expect(a.getByText("Partly right")).toBeVisible();
  await expect(a.getByText("You said: One")).toBeVisible();
  await expect(b.getByText("You said: Three")).toBeVisible();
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

test("a break with a clock everybody sees", async ({ room }) => {
  const h = await room.open();
  await write(h, "Evening", "# x\n\nIs it?\ntrue");
  await h.getByRole("navigation", { name: "Questions" }).getByRole("button").first().click();
  await h.getByRole("textbox", { name: "Title", exact: true }).fill("");
  await h.getByLabel("A break with a clock").selectOption("10 minutes");
  await expect(h.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Break");
  await expect(h.getByText("Saved", { exact: true })).toBeVisible();
  const pin = await room.host(h, "Evening");
  await h.getByRole("button", { name: "Remote control" }).click();
  const remote = await room.phone();
  await remote.goto((await h.getByRole("link", { name: "Open the remote control" }).getAttribute("href"))!);
  await h.getByRole("button", { name: "Done" }).click();
  const p = await room.join(pin, "Ann");
  await start(h);
  for (const page of [h, p, remote]) {
    await expect(page.getByRole("heading", { name: "Break" })).toBeVisible();
    await expect(page.getByRole("timer")).toHaveText(/^(10:00|9:5\d)$/);
    await expect(page.getByRole("timer")).toHaveAccessibleName("10 minutes left");
  }
  await accessible(h, "a break");
  await accessible(p, "a break on a phone");
  await h.getByRole("button", { name: "Next", exact: true }).click();
  await expect(h.getByRole("heading", { name: "Is it?" })).toBeVisible();
});

test("from the couch: a television, and a remote control that also plays again", async ({ room }) => {
  const h = await room.open();
  await h.setViewportSize({ width: 1920, height: 1080 });
  await write(h, "Couch", "Is it?\ntrue\n% Ask Opa");
  const pin = await room.host(h, "Couch");
  expect((await h.getByLabel("QR code to join").boundingBox())!.width).toBeGreaterThan(300);
  await h.getByRole("button", { name: "Remote control" }).click();
  const remote = await room.phone();
  await remote.goto((await h.getByRole("link", { name: "Open the remote control" }).getAttribute("href"))!);
  await h.getByRole("button", { name: "Done" }).click();
  const p = await room.join(pin, "Ann");
  await remote.getByRole("button", { name: "Autopilot off" }).click();
  await expect(h.getByRole("button", { name: "Autopilot on" })).toBeVisible();
  await remote.getByRole("button", { name: "Autopilot on" }).click();
  await start(h);
  await expect(remote.getByText("Ask Opa")).toBeVisible();
  await p.getByRole("button", { name: "True" }).click();
  await expect(p.getByText("Spot on")).toBeVisible();
  for (const screen of [h, p]) await expect(screen.getByText("Ask Opa")).toHaveCount(0);
  await expect(remote.getByRole("button", { name: "Final results" })).toBeEnabled();
  await remote.getByRole("button", { name: "Final results" }).click();
  await expect(h.getByText("takes the crown")).toBeVisible();
  await accessible(remote, "the remote control at the end");
  await remote.getByRole("button", { name: "Play again" }).click();
  // The big screen, the remote control and the player all go along.
  await expect(h).not.toHaveURL(new RegExp(pin));
  const next = h.url().split("/").pop()!;
  await remote.waitForURL(`**/remote/${next}`);
  await p.getByRole("button", { name: /^Play again|Join/ }).or(p.getByRole("link", { name: /Join/ })).first().click();
  await expect(h.getByRole("button", { name: "Ann" })).toBeVisible();
});

test("tapping the right spot on a picture, by finger and by keyboard", async ({ room }) => {
  const h = await room.open();
  await write(h, "Spots", "Where is it?\n* x\n- y");
  await h.getByRole("group", { name: "Question type" }).getByRole("button", { name: "On the picture" }).click();
  await expect(h.getByText("Question 1: add a picture.")).toBeVisible();
  // Twice as wide as high.
  const png = await h.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 800, height: 400 });
    const paint = canvas.getContext("2d")!;
    paint.fillStyle = "#9cf";
    paint.fillRect(0, 0, 800, 400);
    return canvas.toDataURL().split(",")[1]!;
  });
  await h.locator("input[accept^=image]").first().setInputFiles({ name: "p.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  const board = h.getByRole("button", { name: /^Picture\./ });
  const tap = async (page: typeof h, x: number, y: number) => {
    const target = page.getByRole("button", { name: /^Picture\./ });
    const box = (await target.boundingBox())!;
    await target.click({ position: { x: box.width * x, y: box.height * y } });
  };
  await expect(board).toBeVisible();
  await tap(h, 0.25, 0.5);
  await expect(board).toHaveAccessibleName(/25% from the left and 50% from the top/);
  await accessible(h, "editor with a spot");
  await h.getByRole("button", { name: "Host this quiz" }).click();
  await h.waitForURL(/\/host\/\d{6}/);
  const pin = h.url().split("/").pop()!;
  const ann = await room.join(pin, "Ann");
  const bob = await room.join(pin, "Bob");
  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();
  // Everything on one 720p screen, without scrolling.
  expect(await h.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  await tap(ann, 0.28, 0.5);
  await accessible(ann, "phone with a picture");
  await ann.getByRole("button", { name: "Send" }).click();
  await bob.getByRole("button", { name: /^Picture\./ }).focus();
  await bob.keyboard.press("Shift+ArrowRight");
  await expect(bob.getByRole("button", { name: /Your spot is 50% from the left/ })).toBeVisible();
  await bob.keyboard.press("ArrowRight");
  await bob.getByRole("button", { name: "Send" }).click();
  await expect(ann.getByText("Spot on")).toBeVisible();
  await expect(bob.getByText("Not this time")).toBeVisible();
  await expect(h.getByText("1 got it")).toBeVisible();
  await accessible(h, "spots on the big screen");
  await end(h);
  await h.locator("summary").first().click();
  await expect(h.getByText("On the spot ✓")).toBeVisible();
  // Who missed it sees where it was.
  await bob.getByText("The one you missed").click();
  await expect(bob.locator("details img")).toBeVisible();

  await h.goto("/library");
  await h.getByRole("listitem").filter({ hasText: "Spots" }).first().getByRole("link", { name: "Practise" }).click();
  await tap(h, 0.9, 0.5);
  await h.getByRole("button", { name: "Send" }).click();
  await expect(h.getByText("Not this time")).toBeVisible();
  await expect(h.getByRole("main").locator("img")).toHaveCount(1);
});

test("answers that are pictures", async ({ room, browserName }) => {
  const h = await room.open();
  await write(h, "Colours", "Which one is red?\n* Rood\n- Blauw\n- Groen");
  const paint = (colour: string) => h.evaluate(async (c) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 300, height: 200 });
    const brush = canvas.getContext("2d")!;
    brush.fillStyle = c;
    brush.fillRect(0, 0, 300, 200);
    return canvas.toDataURL("image/png").split(",")[1]!;
  }, colour);
  const colours = ["#d33", "#36c", "#3a5"];
  const files = await Promise.all(colours.map(async (c) => ({ name: "x.png", mimeType: "image/png", buffer: Buffer.from(await paint(c), "base64") })));
  // Not one after the other: hosting waits for all of them.
  for (const [i, file] of files.entries()) await h.getByLabel(`Picture for option ${i + 1}`).setInputFiles(file);
  for (const n of [1, 2]) {
    await expect(h.getByRole("button", { name: `Remove the picture of option ${n}` })).toBeVisible();
    await h.getByRole("textbox", { name: `Option ${n}` }).fill("");
  }
  if (browserName === "chromium") await accessible(h, "picture options in the editor");
  await h.getByRole("button", { name: "Host" }).click();
  await h.waitForURL(/\/host\/\d{6}/);
  const pin = h.url().split("/").pop()!;
  const ann = await room.join(pin, "Ann");
  const bo = await room.join(pin, "Bo");
  await start(h);
  await expect(h.getByRole("img", { name: "Picture 2" })).toBeVisible();
  await expect(ann.getByRole("button", { name: /Picture 1/ })).toBeVisible();
  if (browserName === "chromium") {
    await accessible(h, "picture options");
    await accessible(ann, "picture options on a phone");
  }
  // Everything on one screen, without scrolling.
  for (const page of [h, ann]) expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  await ann.getByRole("button", { name: /Picture 1/ }).click();
  await bo.getByRole("button", { name: /Groen/ }).click();
  await expect(ann.getByText("Spot on")).toBeVisible();
  await expect(bo.getByText("🖼️ 1")).toBeVisible();
  await expect(bo.locator("main img")).toHaveCount(1);
  await expect(h.getByText("✓ Right")).toBeVisible();
});

/** A tone, as a file someone could pick. */
function tone(seconds: number): Buffer {
  const rate = 8000;
  const file = Buffer.alloc(44 + seconds * rate * 2);
  file.write("RIFF", 0);
  file.writeUInt32LE(file.length - 8, 4);
  file.write("WAVEfmt ", 8);
  [16, 0x10001, rate, rate * 2, 0x100002].forEach((n, i) => file.writeUInt32LE(n, 16 + i * 4));
  file.write("data", 36);
  file.writeUInt32LE(file.length - 44, 40);
  for (let i = 0; i < seconds * rate; i++) file.writeInt16LE(Math.round(Math.sin(i / 3) * 9000), 44 + i * 2);
  return file;
}

test("a music round: a part of a song on the big screen alone", async ({ room }) => {
  const h = await room.open();
  await write(h, "Music", "Which song?\n* This\n- That");
  const input = h.getByLabel("Add sound");
  await input.setInputFiles({ name: "x.mp3", mimeType: "audio/mpeg", buffer: Buffer.from("x") });
  await expect(h.getByText("That file is not a sound this browser can read.")).toBeVisible();
  await input.setInputFiles({ name: "song.wav", mimeType: "audio/wav", buffer: tone(45) });
  await h.getByRole("slider").fill("12");
  await expect(h.getByText("Now 0:12 to 0:42.")).toBeVisible();
  await accessible(h, "choosing a part of a song");
  // Its start is already in the quiz; another part takes its place.
  const chosen = h.getByLabel("Sound clip");
  /** Away to another question without a word about the part, and back. */
  const kept = async (before = "") => {
    await expect(h.getByRole("slider")).toBeVisible();
    await h.getByRole("button", { name: "Add question" }).click();
    await expect(h.getByRole("slider")).toHaveCount(0);
    await h.getByRole("navigation", { name: "Questions" }).getByRole("listitem").first().getByRole("button").first().click();
    await expect(chosen).not.toHaveAttribute("src", before);
    const src = await chosen.getAttribute("src");
    await h.getByRole("navigation", { name: "Questions" }).getByRole("listitem").nth(1).getByRole("button").first().click();
    await h.getByRole("button", { name: "Delete", exact: true }).click();
    return src;
  };
  await h.getByRole("button", { name: "Cancel" }).click();
  await expect(chosen).toHaveCount(0);
  await input.setInputFiles({ name: "song.wav", mimeType: "audio/wav", buffer: tone(45) });
  const start0 = await kept();
  await h.getByLabel("Replace sound").setInputFiles({ name: "song.wav", mimeType: "audio/wav", buffer: tone(45) });
  await h.getByRole("slider").fill("10");
  // At once, while the slider has hardly stopped.
  await kept(start0!);
  await h.getByLabel("Replace sound").setInputFiles({ name: "song.wav", mimeType: "audio/wav", buffer: tone(45) });
  await h.getByRole("slider").fill("10");
  await h.getByRole("button", { name: "Use this part" }).click();
  await expect(h.getByRole("button", { name: "Remove sound" })).toBeVisible();
  const long = await chosen.getAttribute("src");
  // A short one needs no choice. It also fits twice in the storage of WebKit, which has room for half as much text.
  await h.getByLabel("Replace sound").setInputFiles({ name: "short.wav", mimeType: "audio/wav", buffer: tone(6) });
  await expect(chosen).not.toHaveAttribute("src", long!);
  await h.getByRole("button", { name: "Host this quiz" }).click();
  await h.waitForURL(/\/host\/\d{6}/);
  const ann = await room.join(h.url().split("/").pop()!, "Ann");
  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();
  const clip = h.getByLabel("Sound clip");
  await expect(clip).toBeVisible();
  const state = () => clip.evaluate((a: HTMLAudioElement) => ({ at: a.currentTime, paused: a.paused, length: Math.round(a.duration) }));
  await expect.poll(async () => (await state()).at).toBeGreaterThan(0);
  // On the player, the space bar is for the sound and not for the game.
  await clip.focus();
  await h.keyboard.press("Space");
  await expect(h.getByRole("timer").first()).toBeVisible();
  expect((await state()).length).toBe(6);
  await expect(ann.locator("audio")).toHaveCount(0);
  await ann.getByRole("button", { name: "This" }).click();
  await expect(ann.getByText("Spot on")).toBeVisible();
  await expect.poll(async () => (await state()).paused).toBe(true);
});

test("someone at home sees the picture and hears the sound on the phone", async ({ room }) => {
  const h = await room.open();
  await write(h, "Apart", "Which song?\n* This\n- That\n\n# The end\n> Bye");
  await h.getByRole("button", { name: /Which song/ }).click();
  await h.getByLabel("Add sound").setInputFiles({ name: "short.wav", mimeType: "audio/wav", buffer: tone(3) });
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await h.locator("input[accept^=image]").first().setInputFiles({ name: "dot.png", mimeType: "image/png", buffer: png });
  await expect(h.getByRole("button", { name: "Remove picture" })).toBeVisible();
  await h.getByRole("button", { name: "Host this quiz" }).click();
  await h.waitForURL(/\/host\/\d{6}/);
  await rules(h);
  await h.getByRole("button", { name: "Pictures and sound only here" }).click();
  await expect(h.getByRole("button", { name: "Pictures and sound on phones too" })).toBeVisible();
  const ann = await room.join(h.url().split("/").pop()!, "Ann");
  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();
  await expect(ann.getByLabel("Sound clip")).toBeVisible();
  await expect(ann.locator("main img")).toHaveCount(1);
  await accessible(ann, "phone of someone at home");
  await ann.getByRole("button", { name: "This" }).click();
  await expect(ann.getByText("Spot on")).toBeVisible();
  await h.getByRole("button", { name: "Standings" }).click();
  await h.getByRole("button", { name: "Next question" }).click();
  await expect(ann.getByText("Bye")).toBeVisible();
});

test("a score from 1 to 5, with one time for every question", async ({ room }) => {
  const h = await room.open();
  await write(h, "Scores", "First?\n* yes\n- no\n! 60\n\nSecond?\n* yes\n- no\n! 10");
  await h.getByRole("button", { name: /Second/ }).click();
  await h.getByRole("button", { name: "Same time for every question" }).click();
  await h.getByRole("button", { name: "Change all of them?" }).click();
  await expect(h.getByRole("button", { name: "Same time for every question" })).toHaveCount(0);
  await h.getByRole("button", { name: /First/ }).click();
  await expect(h.getByRole("combobox", { name: "Time" })).toHaveValue("10");
  await h.getByRole("button", { name: "Add question" }).click();
  await h.getByRole("button", { name: "Poll", exact: true }).click();
  await h.getByLabel("Question", { exact: true }).fill("How was tonight?");
  await h.getByRole("button", { name: "A score from 1 to 5" }).click();
  await expect(h.getByRole("textbox", { name: "Option 5" })).toHaveValue("5");
  await h.getByRole("button", { name: /Second/ }).click();
  await h.getByRole("button", { name: "Delete", exact: true }).click();
  await h.getByRole("button", { name: /First/ }).click();
  await h.getByRole("button", { name: "Delete", exact: true }).click();
  await h.getByRole("button", { name: "Host this quiz" }).click();
  await h.waitForURL(/\/host\/\d{6}/);
  const pin = h.url().split("/").pop()!;
  const phones = [await room.join(pin, "Ann"), await room.join(pin, "Bo")];
  await start(h);
  await phones[0]!.getByRole("button", { name: "5" }).click();
  await phones[1]!.getByRole("button", { name: "4" }).click();
  await expect(h.getByText("Average: 4.5")).toBeVisible();
  await accessible(h, "a score with its average");
});

test("a long list on a small phone keeps the clock and the button in sight", async ({ room }) => {
  const h = await room.open();
  await write(h, "Long", "Which of these swim very well, also when it is cold outside?\n* otters\n* seals\n* ducks\n- cats\n- hens\n- goats");
  const pin = await room.host(h, "Long");
  const p = await room.join(pin, "Ann");
  await p.setViewportSize({ width: 320, height: 568 });
  await start(h);
  await p.getByRole("button", { name: "seals" }).click();
  await expect(p.getByRole("button", { name: "Send" })).toBeInViewport({ ratio: 1 });
  await p.getByRole("button", { name: "goats" }).scrollIntoViewIfNeeded();
  await p.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect(p.getByRole("timer")).toBeInViewport({ ratio: 1 });
  await expect(p.getByRole("button", { name: "Send" })).toBeInViewport({ ratio: 1 });
  // Twice as big, as some people have it.
  await p.setViewportSize({ width: 195, height: 422 });
  await p.getByRole("button", { name: "otters" }).click();
  await p.setViewportSize({ width: 320, height: 568 });
  await accessible(p, "a long list on a small phone");
  const late = await room.phone();
  await h.getByRole("button", { name: "Close question" }).click();
  await expect(h.getByRole("button", { name: "Final results" })).toBeVisible();
  await late.goto(`/play/${pin}`);
  await late.getByLabel("Your name").fill("Bo");
  await late.getByRole("button", { name: "Take a seat" }).click();
  await expect(late.getByText("You play along from here.")).toBeVisible();
});

test("a brainstorm: words first, then a vote on them", async ({ room }) => {
  const h = await room.open();
  await write(h, "Trip", "Where shall we go?\n?");
  const pin = await room.host(h, "Trip");
  const [ann, bo, cas] = [await room.join(pin, "Ann"), await room.join(pin, "Bo"), await room.join(pin, "Cas")];
  await start(h);
  for (const [p, word] of [[ann, "Beach"], [bo, "Zoo"], [cas, "Rude"]] as const) {
    await p.getByLabel("Your answer").fill(word);
    await p.getByRole("button", { name: "Send" }).click();
  }
  await h.getByRole("button", { name: /^Rude/ }).click();
  await accessible(h, "words to vote on");
  await h.getByRole("button", { name: "Vote on these" }).click();
  await expect(h.getByText("Question 2 of 2")).toBeVisible();
  for (const p of [ann, bo, cas]) await p.getByRole("button", { name: "Zoo" }).click();
  await expect(ann.getByText("Thanks for voting")).toBeVisible();
  await expect(h.getByRole("main").getByRole("listitem")).toHaveCount(2);
  await expect(h.getByRole("main").getByRole("listitem").filter({ hasText: "Zoo" })).toContainText("3");
  await expect(h.getByRole("main").getByText("Rude")).toHaveCount(0);
  // Nobody wins a brainstorm.
  await h.getByRole("button", { name: "Final results" }).click();
  await expect(h.getByRole("heading", { name: "That was it" })).toBeVisible();
  await expect(ann.getByRole("heading", { name: "That was it" })).toBeVisible();
  await expect(h.getByText("crown")).toHaveCount(0);
});

test("a vote on the words, started from the remote control", async ({ room }) => {
  const h = await room.open();
  await write(h, "Trip", "Where shall we go?\n?");
  const pin = await room.host(h, "Trip");
  await h.getByRole("button", { name: "Remote control" }).click();
  const link = (await h.getByRole("link", { name: "Open the remote control" }).getAttribute("href"))!;
  const remote = await room.phone();
  await remote.goto(link);
  await h.getByRole("button", { name: "Done" }).click();
  const [ann, bo, cas] = [await room.join(pin, "Ann"), await room.join(pin, "Bo"), await room.join(pin, "Cas")];
  await start(h);
  for (const [p, word] of [[ann, "Beach"], [bo, "Zoo"], [cas, "Rude"]] as const) {
    await p.getByLabel("Your answer").fill(word);
    await p.getByRole("button", { name: "Send" }).click();
  }
  const rude = remote.getByRole("button", { name: "Rude" });
  await rude.click();
  await expect(rude).toHaveAttribute("aria-pressed", "false");
  await accessible(remote, "words on the remote control");
  await remote.getByRole("button", { name: "Vote on these" }).click();
  await expect(ann.getByRole("button", { name: "Zoo" })).toBeVisible();
  await expect(ann.getByRole("button", { name: "Rude" })).toHaveCount(0);
});

test("a full screen at the answer fits a small projector, and phones and the remote show the picture too", async ({ room }) => {
  const h = await room.open();
  await h.goto("/library");
  const paint = (w: number, height: number) => h.evaluate(([x, y]) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: x, height: y });
    const brush = canvas.getContext("2d")!;
    brush.fillStyle = "#58a";
    brush.fillRect(0, 0, x!, y!);
    return canvas.toDataURL("image/jpeg");
  }, [w, height]);
  const [wide, tall] = [await paint(900, 600), await paint(500, 900)];
  const six = (image?: string) => Array.from({ length: 6 }, (_, i) => ({ id: `${i}`, text: `Option with text ${i + 1}`, image }));
  const note = "Six options, a picture and a fact of two lines. ".repeat(4);
  const base = { seconds: 20, double: false, options: [], correct: [], accepted: [], note, image: wide };
  const quiz = {
    title: "Full", description: "", emoji: "x", questions: [
      { ...base, type: "choice", prompt: "Which of these six pictures goes with the large one?", slow: true, options: six(wide), correct: ["1"] },
      { ...base, type: "order", prompt: "Put these six things in order", options: six() },
      { ...base, type: "text", prompt: "What is on the picture?", accepted: ["owl"], image: tall },
      { ...base, type: "pin", prompt: "Where is it?", image: tall, spot: { x: 50, y: 50, r: 4, ratio: 1.8 } },
    ],
  };
  // Before that nobody listens to the file input.
  await expect(h.getByRole("button", { name: "Import" })).toBeEnabled();
  await h.getByLabel("Import a quiz file").setInputFiles({ name: "q.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(quiz)) });
  await expect(h.getByRole("heading", { name: "Full" })).toBeVisible();
  const pin = await room.host(h, "Full");
  await rules(h);
  await h.getByRole("button", { name: "Pictures and sound only here" }).click();
  const p = await room.join(pin, "Ann");
  await h.getByRole("button", { name: "Remote control" }).click();
  const link = await h.getByRole("link", { name: "Open the remote control in a new tab" }).getAttribute("href");
  const remote = await room.phone();
  await remote.goto(link!);
  await h.getByRole("button", { name: "Done" }).click();
  await start(h);
  for (let i = 0; i < 4; i++) {
    await h.getByRole("button", { name: "Skip ahead" }).click();
    await h.getByRole("button", { name: "Close question" }).click();
    await expect(h.getByText("Did you know?")).toBeVisible();
    expect(await h.evaluate(() => document.documentElement.scrollHeight - innerHeight), quiz.questions[i]!.type).toBeLessThanOrEqual(0);
    await expect(p.getByText("Time flew by")).toBeVisible();
    // The picture of the question, or the one with the spot. And the right option, if that has one.
    await expect(p.getByRole("main").locator("img")).toHaveCount(i === 0 ? 2 : 1);
    await expect(p.locator("[data-haze]")).toHaveCount(0);
    await expect(remote.getByRole("main").locator("img")).toHaveCount(i === 3 ? 1 : 0);
    if (i === 3) break;
    await h.getByRole("button", { name: "Standings" }).click();
    await h.getByRole("button", { name: "Next question" }).click();
  }
});

test("a picture of the result, from the big screen and from a phone", async ({ room }) => {
  const h = await room.open();
  await write(h, "Souvenir", "One?\n* yes\n- no");
  await h.getByRole("button", { name: "Host this quiz" }).click();
  await h.waitForURL(/\/host\/\d{6}/);
  const pin = h.url().split("/").pop()!;
  const ann = await room.join(pin, "Ann");
  await room.join(pin, "Bo");
  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();
  await ann.getByRole("button", { name: "yes" }).click();
  await h.getByRole("button", { name: "Close question" }).click();
  await end(h);
  await ann.getByRole("button", { name: "Great" }).click();
  await expect(ann.getByText("Thanks, passed on without your name.")).toBeVisible();
  await expect(h.getByRole("region", { name: "What the otters thought" })).toHaveText("🤩 1");
  await accessible(ann, "the end on a phone");
  await accessible(h, "the end on the big screen");
  for (const page of [h, ann]) {
    // Not every browser here can share, so all of them save.
    await page.evaluate(() => { navigator.canShare = () => false; });
    const saved = page.waitForEvent("download");
    await page.getByRole("button", { name: "Picture of the result" }).click();
    const file = await saved;
    expect(file.suggestedFilename()).toMatch(/^Souvenir[ _]results\.png$/);
    const png = readFileSync(await file.path());
    // Width and height stand in the first block of a PNG.
    expect([png.toString("latin1", 1, 4), png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(["PNG", 1080, 1080]);
    // An empty canvas would be a few kB.
    expect(png.length).toBeGreaterThan(30_000);
  }
});

test("who was first stays readable above the answers, on a phone and on a zoomed laptop", async ({ room }) => {
  const h = await room.open({ width: 390, height: 844 });
  await write(h, "Tight", `Which child of the water hangs upside down?\n* Bats\n- All of them\n- Oysters\n- Cats\n> ${"A long story about bats that hang upside down all day. ".repeat(4)}`);
  const pin = await room.host(h, "Tight");
  const players = [await room.join(pin, "Annemieke"), await room.join(pin, "Bo")];
  await start(h);
  await players[0]!.getByRole("button", { name: "Bats" }).click();
  // Nobody is first when two are equally fast.
  await h.waitForTimeout(500);
  await players[1]!.getByRole("button", { name: "Bats" }).click();
  const line = h.getByText(/was first, in/);
  await expect(line).toBeVisible();
  for (const [width, height] of [[390, 844], [683, 384], [820, 1180], [1280, 720]] as const) {
    await h.setViewportSize({ width, height });
    await h.waitForTimeout(700);
    const above = (await line.boundingBox())!;
    const option = (await h.getByRole("main").getByRole("listitem").first().boundingBox())!;
    expect(above.y + above.height, `${width} by ${height}`).toBeLessThanOrEqual(option.y + 1);
  }
});
