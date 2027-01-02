import { readFile } from "node:fs/promises";
import { accessible, end, expect, fits, rules, start, test, write } from "./room";

test("writing a quiz and hosting it", async ({ room }) => {
  const h = await room.open();
  await h.goto("/library");
  await h.getByRole("button", { name: "New quiz" }).click();
  await h.getByLabel("Quiz title").fill("Our quiz");
  await h.getByRole("button", { name: /Paste questions/ }).click();
  await h.getByLabel("Questions as text").fill("First?\n* yes\n- no\n\nSecond?\n~ 12 km");
  await h.getByRole("dialog").getByRole("button", { name: /^Add/ }).click();
  const list = h.getByRole("navigation", { name: "Questions" }).locator("li");
  await expect(list).toHaveCount(2);
  // Saved without a button: a refresh keeps everything.
  await expect.poll(() => h.evaluate(() => localStorage.getItem("guyhoot:quizzes") ?? "")).toContain("Second?");
  await h.reload();
  await expect(h.getByLabel("Quiz title")).toHaveValue("Our quiz");
  await expect(list).toHaveCount(2);
  await room.host(h, "Our quiz");
});

test("deleting a question and undoing it", async ({ room }) => {
  const h = await room.phone();
  await h.goto("/library");
  await h.getByRole("link", { name: "Edit" }).first().click();
  const list = h.getByRole("navigation", { name: "Questions" }).locator("li");
  await expect(list.first()).toBeVisible();
  const before = await list.allInnerTexts();
  await list.nth(1).getByRole("button").click();
  await h.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(h.getByText("Deleted:")).toBeVisible();
  await expect(list).toHaveCount(before.length - 1);
  await h.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => list.allInnerTexts()).toEqual(before);
});

test("a ready-made quiz", async ({ room }) => {
  const h = await room.phone();
  await h.goto("/library");
  await h.getByRole("button", { name: "Add Christmas Eve quiz" }).click();
  await expect(h.getByRole("heading", { name: "Christmas Eve quiz" })).toBeVisible();
  await room.host(h, "Christmas Eve quiz");
});

test("hosting waits for a picture that is still being shrunk", async ({ room }) => {
  const h = await room.open();
  await h.goto("/library");
  await h.getByRole("link", { name: "Edit" }).first().click();
  await expect(h.getByLabel("Quiz title")).toBeVisible();
  // A slow phone: decoding the picture takes two seconds.
  await h.evaluate(() => {
    const decode = window.createImageBitmap.bind(window);
    window.createImageBitmap = (async (...args: Parameters<typeof decode>) => {
      await new Promise((done) => setTimeout(done, 2000));
      return decode(...args);
    }) as typeof window.createImageBitmap;
  });
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await h.locator("input[accept^=image]").first().setInputFiles({ name: "dot.png", mimeType: "image/png", buffer: png });
  await expect(h.getByText("Shrinking…")).toBeVisible();
  await h.getByRole("button", { name: "Host" }).click();
  await h.waitForURL(/\/host\/\d{6}/);
  const pin = h.url().split("/").pop();
  expect(await h.evaluate((p) => localStorage.getItem(`guyhoot:game:${p}`), pin)).toContain("data:image/");
});

test("searching a long library", async ({ room }) => {
  const h = await room.phone();
  await h.goto("/library");
  await expect(h.getByRole("link", { name: "Edit" })).toHaveCount(3);
  await expect(h.getByLabel("Search your quizzes")).toHaveCount(0);
  await h.getByRole("button", { name: /^More/ }).first().click();
  await accessible(h, "more to do with a quiz");
  for (let i = 4; i <= 7; i++) {
    await h.getByRole("button", { name: "Copy", exact: true }).first().click();
    await expect(h.getByRole("link", { name: "Edit" })).toHaveCount(i);
  }
  await h.getByLabel("Search your quizzes").fill("BELGIUM");
  await expect(h.getByRole("heading", { name: /Belgium/ }).first()).toBeVisible();
  await expect(h.getByRole("heading", { name: "Things developers argue about", exact: true })).toHaveCount(0);
  await h.getByLabel("Search your quizzes").fill("zebra");
  await expect(h.getByText("No quiz with “zebra”.")).toBeVisible();
  await h.getByLabel("Search your quizzes").fill("");
  const copy = h.getByRole("listitem").filter({ hasText: "(copy)" });
  await copy.first().getByRole("button", { name: /^More/ }).click();
  await copy.first().getByRole("button", { name: "Delete" }).click();
  await copy.first().getByRole("button", { name: "Really delete?" }).click();
  await expect(copy).toHaveCount(3);
  await expect(h.getByRole("status").filter({ hasText: "Deleted:" })).toContainText("(copy)");
  await h.screenshot({ path: test.info().outputPath("undo.png") });
  await h.getByRole("button", { name: "Undo" }).click();
  await expect(copy).toHaveCount(4);
  await expect(h.getByRole("button", { name: "Undo" })).toHaveCount(0);
  // Of a shared one the link does not come back, and it says so.
  const last = copy.first();
  await last.getByRole("button", { name: "Share" }).click();
  await expect(h.getByRole("dialog").getByLabel("Link to this quiz")).toBeVisible();
  await h.getByRole("button", { name: "Done" }).click();
  await last.getByRole("button", { name: /^More/ }).click();
  await last.getByRole("button", { name: "Delete" }).click();
  await last.getByRole("button", { name: "Really delete?" }).click();
  await expect(h.getByText("Its link has stopped working, also after undoing.")).toBeVisible();
  await h.getByRole("button", { name: "Hide this message" }).click();
  await expect(copy).toHaveCount(3);
});

test("sharing a quiz by link", async ({ room, browserName }) => {
  const h = await room.phone();
  await h.goto("/library");
  const share = h.getByRole("listitem").filter({ hasText: "Belgium" }).getByRole("button", { name: "Share" });
  await share.click();
  const link = await h.getByRole("dialog").getByLabel("Link to this quiz").inputValue();
  if (browserName === "chromium") await accessible(h, "sharing");
  await h.getByRole("button", { name: "Done" }).click();
  const friend = await room.phone();
  await friend.goto(link);
  if (browserName === "chromium") await accessible(friend, "shared quiz");
  await friend.getByRole("button", { name: "Practise alone" }).click();
  await expect(friend.getByText("Question 1 of 7")).toBeVisible();
  await friend.goto(link);
  await friend.getByRole("button", { name: "Add to my quizzes" }).click();
  await expect(friend.getByRole("heading", { name: "Belgium, more or less" })).toHaveCount(2);
  // Half finished again: still possible to stop sharing, and someone who is practising can go on.
  const practising = await room.phone();
  await practising.goto(link);
  await practising.getByRole("button", { name: "Practise alone" }).click();
  await h.getByRole("listitem").filter({ hasText: "Belgium" }).last().getByRole("link", { name: "Edit" }).click();
  await h.getByRole("textbox", { name: "Question" }).fill("");
  await expect(h.getByText("Saved", { exact: true })).toBeVisible();
  await h.goto("/library");
  await h.getByRole("button", { name: "Shared ✓" }).click();
  await h.getByRole("button", { name: "Stop sharing" }).click();
  await h.getByRole("button", { name: "Stop, and delete the scores?" }).click();
  await practising.getByRole("button", { name: "Three" }).click();
  await expect(practising.getByText("Spot on")).toBeVisible();
  await friend.goto(link);
  await expect(friend.getByText("This quiz is not shared any more")).toBeVisible();
});

test("hosting stops when the picture turns out to be unusable, and then goes ahead", async ({ room }) => {
  const h = await room.open();
  await h.goto("/library");
  await h.getByRole("link", { name: "Edit" }).first().click();
  await expect(h.getByLabel("Quiz title")).toBeVisible();
  await h.evaluate(() => {
    window.createImageBitmap = (async () => {
      await new Promise((done) => setTimeout(done, 1000));
      throw new Error("no");
    }) as typeof window.createImageBitmap;
  });
  await h.locator("input[accept^=image]").first().setInputFiles({ name: "x.heic", mimeType: "image/heic", buffer: Buffer.from("x") });
  const host = h.getByRole("button", { name: "Host this quiz" });
  await host.click();
  await expect(h.getByRole("alert").filter({ hasText: /picture|image/i }).first()).toBeVisible();
  expect(h.url()).toContain("/edit/");
  await host.click();
  await h.waitForURL(/\/host\/\d{6}/);
});

test("a tab from before an update offers to reload, and only then", async ({ room }) => {
  const h = await room.open();
  let live = await (await h.request.get("/version")).text();
  await h.route("/version", (route) => route.fulfill({ body: live }));
  await h.clock.install();
  await h.goto("/library");
  await expect(h.getByRole("button", { name: "New quiz" })).toBeEnabled();
  const comeBack = async () => {
    await h.clock.fastForward("06:00");
    const asked = h.waitForResponse("**/version");
    await h.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await asked;
  };
  await comeBack();
  await expect(h.getByRole("button", { name: "Reload" })).toHaveCount(0);
  live = "something newer";
  await comeBack();
  await h.getByRole("button", { name: "Reload" }).click();
  await expect(h.getByRole("button", { name: "Reload" })).toHaveCount(0);
});

test("a picture that slowly gets sharp", async ({ room }) => {
  const h = await room.open();
  await write(h, "Zoom", "What is it?\n* Owl\n- Fox\n! 10");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await h.locator("input[accept^=image]").first().setInputFiles({ name: "dot.png", mimeType: "image/png", buffer: png });
  await h.getByLabel("Starts blurred, slowly gets sharp").check();
  await h.getByRole("button", { name: "Host this quiz" }).click();
  await h.waitForURL(/\/host\/\d{6}/);
  await room.join(h.url().split("/").pop()!, "Ann");
  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();
  const haze = () => h.locator("[data-haze]").getAttribute("data-haze").then(Number);
  const first = await haze();
  expect(first).toBeGreaterThan(20);
  await expect.poll(haze).toBeLessThan(first / 2);
  await h.getByRole("button", { name: "Close question" }).click();
  await expect.poll(haze).toBe(0);

  await h.goto("/library");
  await h.getByRole("listitem").filter({ hasText: "Zoom" }).first().getByRole("link", { name: "Practise" }).click();
  expect(await haze()).toBeGreaterThan(10);
});

test("playing a shared quiz alone, and landing on its list", async ({ room }) => {
  const h = await room.open();
  await write(h, "Duel", "One?\n* yes\n- no\n\nTwo?\n* yes\n- no");
  await h.goto("/library");
  await h.getByRole("listitem").filter({ hasText: "Duel" }).first().getByRole("button", { name: "Share" }).click();
  const link = await h.getByLabel("Link to this quiz").inputValue();
  const p = await room.phone();
  await p.goto(link);
  await p.getByRole("button", { name: "Practise alone" }).click();
  const say = async (answer: string, then: string) => {
    await p.getByRole("button", { name: new RegExp(`${answer}$`) }).click();
    await p.getByRole("button", { name: then }).click();
  };
  await say("yes", "Next question");
  await say("no", "See how you did");
  await p.getByLabel("Your name").fill("Ann");
  await p.getByRole("button", { name: "Put me on the list" }).click();
  await expect(p.getByRole("region", { name: "Who played it" })).toContainText("Ann1 of 2");
  await accessible(p, "score on the list");
  await expect(h.getByRole("dialog")).toContainText("Ann1 of 2");
  // Only whoever shares it can take a name off.
  await expect(p.getByRole("button", { name: "Remove Ann" })).toHaveCount(0);
  await expect(h.getByRole("button", { name: "Remove Ann" })).toBeVisible();
  // Repeating only the mistakes is no second try for the list.
  await p.getByRole("button", { name: "Practise that one again" }).click();
  await say("yes", "See how you did");
  await expect(p.getByRole("button", { name: "Put me on the list" })).toHaveCount(0);
  await p.goto(link);
  await expect(p.getByRole("region", { name: "Who played it" })).toContainText("Ann1 of 2");

  // With a deadline, the list closes by itself.
  const until = h.getByLabel("New scores count until the end of");
  await until.selectOption({ index: 1 });
  await expect(p.getByText(/^Your score counts until .*23:59/)).toBeVisible();
  await accessible(h, "sharing with a deadline");
  await p.clock.setFixedTime(Date.now() + 2 * 24 * 3600 * 1000);
  await p.reload();
  await expect(p.getByText(/^The list closed on .*23:59/)).toBeVisible();
  await p.getByRole("button", { name: "Practise alone" }).click();
  await say("yes", "Next question");
  await say("yes", "See how you did");
  await expect(p.getByText(/^The list closed on .*23:59/)).toBeVisible();
  await expect(p.getByRole("button", { name: "Put me on the list" })).toHaveCount(0);
  await until.selectOption("No deadline");
  await expect(p.getByRole("button", { name: "Put me on the list" })).toBeVisible();
  await h.getByRole("button", { name: "Remove Ann" }).click();
  await h.getByRole("button", { name: "Sure?" }).click();
  await expect(h.getByRole("dialog")).not.toContainText("Ann1 of 2");
  await expect(p.getByRole("region", { name: "Who played it" })).toHaveCount(0);
});

test("questions from another quiz", async ({ room }) => {
  const h = await room.phone();
  await write(h, "Mix", "Mine?\n* yes\n- no");
  await h.getByRole("button", { name: "From another quiz" }).click();
  const dialog = h.getByRole("dialog", { name: "From another quiz" });
  await expect(dialog.getByRole("button", { name: "Add questions" })).toBeDisabled();
  await dialog.getByLabel("Search questions").fill("no such thing");
  await expect(dialog.getByRole("status")).toContainText("no such thing");
  await dialog.getByLabel("Search questions").fill("Belgium, more");
  const boxes = dialog.getByRole("checkbox");
  await boxes.nth(1).check();
  await boxes.nth(0).check();
  // What was ticked stays, also when a search hides it.
  await dialog.getByLabel("Search questions").fill("");
  await accessible(h, "questions from another quiz");
  await dialog.getByRole("button", { name: "Add 2 questions" }).click();
  await expect(dialog).toHaveCount(0);
  const list = h.getByRole("navigation", { name: "Questions" }).locator("li");
  await expect(list).toHaveCount(3);
  await expect(h.getByText("Saved", { exact: true })).toBeVisible();
  await h.reload();
  await expect(list).toHaveCount(3);
  await room.host(h, "Mix");
});

test("a quiz on paper keeps the answers on another page", async ({ room, browserName }) => {
  const h = await room.phone();
  await write(h, "Paper", "Bird?\n* owl\n- ant\n\nHow far?\n~ 12 km\n\nSort\n+ one\n+ two\n+ three\n\n# Round two\n% Bring the microphone");
  await h.goto("/library");
  await h.getByRole("button", { name: "More: Paper" }).click();
  await h.getByRole("link", { name: "Print" }).click();
  await expect(h.getByRole("heading", { name: "3. Sort" })).toBeVisible();
  await expect(h.getByText("one → two → three")).toBeVisible();
  await expect(h.getByText("Round two 📝 Bring the microphone")).toBeVisible();
  await accessible(h, "on paper");
  if (browserName !== "chromium") return;
  await h.emulateMedia({ media: "print" });
  await expect(h.getByRole("button", { name: "Print" })).toBeHidden();
  const pdf = (await h.pdf({ format: "A4" })).toString("latin1");
  expect(pdf.match(/\/Type \/Page\b(?!s)/g)).toHaveLength(2);
});

test("the longest words fit on the smallest phone", async ({ room }) => {
  const small = { width: 320, height: 568 };
  const word = "Arbeidsongeschiktheidsverzekeringsmaatschappij";
  const h = await room.open();
  await write(h, word, `Wat is een ${word}?\n* ${word} één\n- ${word} twee`);
  const pin = await room.host(h, word);
  const p = await room.open(small);
  const inside = (what: string) => expect.poll(() => p.evaluate(() => document.documentElement.scrollWidth - innerWidth), what).toBe(0);
  await p.goto(`/play/${pin}`);
  await p.getByLabel("Your name").fill("WWWWWWWWWWWWWWWW");
  await p.getByRole("button", { name: "Take a seat" }).click();
  await expect(p.getByText("You’re in")).toBeVisible();
  await inside("lobby");
  await start(h);
  await inside("get ready");
  await h.getByRole("button", { name: "Skip ahead" }).click();
  const timer = p.getByRole("timer");
  await expect(timer).toBeInViewport({ ratio: 1 });
  await inside("question");
  await p.locator("form button").first().click();
  await expect(p.getByText("Spot on")).toBeVisible();
  await inside("result");
  await p.goto("/library");
  await expect(p.getByRole("heading", { name: word })).toBeVisible();
  await inside("library");
});

test("a backup of all quizzes brings back only what is gone", async ({ room }) => {
  const h = await room.open();
  await write(h, "Precious", "First?\n* yes\n- no");
  await h.goto("/library");
  const mine = h.getByRole("listitem").filter({ hasText: "Precious" });
  await expect(mine).toHaveCount(1);
  const saving = h.waitForEvent("download");
  await h.getByRole("button", { name: "Download all quizzes" }).click();
  const backup = await (await saving).path();
  await h.getByRole("button", { name: "More: Precious" }).click();
  await mine.getByRole("button", { name: "Delete" }).click();
  await h.getByRole("button", { name: "Really delete?" }).click();
  await expect(mine).toHaveCount(0);
  const file = h.getByLabel("Import a quiz file");
  await file.setInputFiles(backup);
  await expect(h.getByRole("status")).toHaveText(/^Added: 1\. Already here: [1-9]\d*\.$/);
  await expect(mine).toHaveCount(1);
  await file.setInputFiles(backup);
  await expect(h.getByRole("status")).toHaveText(/^Added: 0\./);
  await accessible(h, "library after a backup");
});

test("dragging a question to another place, and playing only some of them", async ({ room }) => {
  const h = await room.open();
  await write(h, "Seven", ["One", "Two", "Three", "Four", "Five", "Six", "Seven"].map((q) => `${q}?\n* yes\n- no`).join("\n\n"));
  const list = h.getByRole("navigation", { name: "Questions" }).getByRole("listitem");
  await list.filter({ hasText: "Five?" }).dragTo(list.filter({ hasText: "Two?" }));
  await expect(list).toHaveText([/One/, /Five/, /Two/, /Three/, /Four/, /Six/, /Seven/]);
  await list.filter({ hasText: "One?" }).dragTo(list.filter({ hasText: "Three?" }));
  await expect(list).toHaveText([/Five/, /Two/, /Three/, /One/, /Four/, /Six/, /Seven/]);
  await expect(h.getByText("Saved", { exact: true })).toBeVisible();
  const pin = await room.host(h, "Seven");
  await room.join(pin, "Ann");
  await rules(h);
  // One after another without waiting, as a host in a hurry does.
  await h.evaluate(() => {
    const press = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === text)!.click();
    press("Add practice otter");
    const length = document.querySelectorAll("select")[1]!;
    length.value = "5";
    length.dispatchEvent(new Event("change", { bubbles: true }));
    press("Speed counts");
    press("Close the door");
  });
  await expect(h.getByRole("button", { name: "Speed does not count" })).toBeVisible();
  await expect(h.getByRole("button", { name: "Reopen the door" })).toBeVisible();
  await expect(h.getByLabel("How many questions")).toHaveValue("5");
  // Start waits its turn too.
  await h.evaluate(() => {
    const press = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === text)!.click();
    press("Speed does not count");
    const teams = document.querySelector("select")!;
    teams.value = "2";
    teams.dispatchEvent(new Event("change", { bubbles: true }));
    press("Start");
  });
  await expect.poll(() => h.evaluate((key) => JSON.parse(localStorage.getItem(key)!), `guyhoot:game:${pin}`)).toMatchObject({ teams: 2, phase: "ready" });
  await expect(h.getByText("Question 1 of 5")).toBeVisible();
});

test("nothing typed gets lost: a quick reload, and two tabs with the same quiz", async ({ room, browserName }) => {
  const h = await room.open({ width: 390, height: 700 });
  await write(h, "Mine", "One?\n* yes\n- no\n\nTwo?\n* yes\n- no");
  if (browserName === "chromium") {
    // Asked before it goes: by then it is stored.
    h.once("dialog", (d) => void d.accept());
    await h.getByLabel("Short description").or(h.getByLabel("Description")).fill("Typed just before");
    await h.reload();
    await expect(h.getByLabel("Description")).toHaveValue("Typed just before");
  }
  // Another device saves in the very moment before this one does.
  const loser = await room.open();
  await loser.goto(h.url());
  await expect(loser.getByLabel("Quiz title")).toHaveValue("Mine");
  await loser.evaluate(() => {
    const field = document.querySelector<HTMLInputElement>('input[aria-label="Quiz title"]')!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "From the phone");
    field.dispatchEvent(new Event("input", { bubbles: true }));
    const all = JSON.parse(localStorage.getItem("guyhoot:quizzes")!) as { title: string; updatedAt: number }[];
    const same = all.find((q) => q.title === "Mine")!;
    Object.assign(same, { title: "From the laptop", updatedAt: Date.now() + 1 });
    localStorage.setItem("guyhoot:quizzes", JSON.stringify(all));
  });
  const refused = (page: typeof h) => page.getByRole("button", { name: "Keep mine as a copy" });
  await expect(refused(loser)).toBeVisible();
  await loser.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect(refused(loser)).toBeInViewport({ ratio: 1 });
  await accessible(loser, "a save that was refused");
  // Leaving asks first.
  loser.once("dialog", (d) => void d.dismiss());
  await loser.getByRole("link", { name: "otterquiz" }).click();
  await expect(loser.getByLabel("Quiz title")).toBeVisible();
  await refused(loser).click();
  await expect(loser.getByLabel("Quiz title")).toHaveValue("From the phone (copy)");
  await loser.goto("/library");
  await expect(loser.getByRole("heading", { name: "From the" })).toHaveCount(2);
});

test("questions come out of an Excel file, and typed text can come back", async ({ room }) => {
  const h = await room.open({ width: 390, height: 760 });
  await write(h, "File", "One?\n* yes\n- no");
  await h.getByRole("button", { name: "Paste questions" }).click();
  const text = h.getByLabel("Questions as text");
  await text.fill("Two?\n* yes");
  const file = h.getByLabel("Open an Excel or CSV file");
  await file.setInputFiles({ name: "old.xls", mimeType: "application/vnd.ms-excel", buffer: Buffer.from([0xd0, 0xcf, 0, 0]) });
  await expect(h.getByRole("dialog").getByRole("alert")).toContainText("could not be read");
  await expect(text).toHaveValue("Two?\n* yes");
  await file.setInputFiles("src/lib/fixtures/openpyxl.xlsx");
  await expect(h.getByRole("button", { name: "Add 3 questions" })).toBeEnabled();
  await h.screenshot({ path: test.info().outputPath("file.png") });
  await h.getByRole("button", { name: "Put my text back" }).click();
  await expect(text).toHaveValue("Two?\n* yes");
  await file.setInputFiles("src/lib/fixtures/openpyxl.xlsx");
  await h.getByRole("button", { name: "Add 3 questions" }).click();
  await expect(h.getByRole("navigation", { name: "Questions" }).getByRole("listitem")).toHaveCount(4);
});

test("answers that are always right in the same place get mixed", async ({ room }) => {
  const h = await room.open();
  await write(h, "Same", Array.from({ length: 5 }, (_, i) => `Question ${i}?\n* right ${i}\n- wrong\n- worse\n- worst`).join("\n\n"));
  await expect(h.getByText("nearly always in the same place")).toBeVisible();
  await h.getByRole("button", { name: "Mix the answers" }).click();
  await expect(h.getByText("nearly always in the same place")).toHaveCount(0);
  await expect(h.getByText("Saved")).toBeVisible();
  await h.reload();
  await expect(h.getByLabel("Quiz title")).toHaveValue("Same");
  await expect(h.getByText("nearly always in the same place")).toHaveCount(0);
});

test("pasted questions that cannot be read stay to be repaired, and a backup of one quiz adds nothing twice", async ({ room }) => {
  const h = await room.open({ width: 390, height: 760 });
  await write(h, "Paste", "One?\n* yes\n- no");
  await h.getByRole("button", { name: "Paste questions" }).click();
  const text = h.getByLabel("Questions as text");
  await text.fill("Two?\n* yes\n- no\n\nThree?\n* only one\n\nFour?\n= owl");
  await h.getByRole("button", { name: "Add 2 questions" }).click();
  await expect(h.getByText("2 questions added. Only what still needs work is left here.")).toBeVisible();
  await expect(text).toHaveValue("Three?\n* only one");
  await text.fill("Three?\n* only one\n- two");
  await h.getByRole("button", { name: "Add 1 question" }).click();
  await expect(text).toBeHidden();
  await expect(h.getByRole("navigation", { name: "Questions" }).getByRole("listitem")).toHaveCount(4);
  await expect(h.getByText("Saved")).toBeVisible();

  await h.goto("/library");
  const only = await h.evaluate(() => {
    const [quiz] = JSON.parse(localStorage.getItem("guyhoot:quizzes")!).filter((q: { title: string }) => q.title === "Paste");
    return JSON.stringify([quiz]);
  });
  await h.locator("input[type=file]").first().setInputFiles({ name: "all.json", mimeType: "application/json", buffer: Buffer.from(only) });
  await expect(h.getByText(/Already here: 1/)).toBeVisible();
  await expect(h.getByRole("heading", { name: "Paste" })).toHaveCount(1);
});

test("leaving after a save that failed asks first", async ({ room }) => {
  const h = await room.open();
  await write(h, "Not lost", "One?\n* yes\n- no");
  await h.evaluate(() => { Storage.prototype.setItem = () => { throw new Error("full"); }; });
  await h.getByLabel("Quiz title").fill("Newer");
  let asked = 0;
  h.on("dialog", (d) => { asked++; void d.dismiss(); });
  // At once, before it is known that the save fails.
  await h.getByRole("link", { name: "otterquiz" }).click();
  await expect(h.getByRole("alert").filter({ hasText: "storage is full" })).toBeVisible();
  expect(asked).toBe(0);
  await h.getByRole("link", { name: "otterquiz" }).click();
  expect(asked).toBe(1);
  await expect(h.getByLabel("Quiz title")).toHaveValue("Newer");
});

test("a number with its unit stays right when the unit changes", async ({ room }) => {
  const h = await room.open();
  await write(h, "Units", "How far?\n~ 5");
  const [value, unit] = [h.getByLabel("True value"), h.getByLabel("Unit")];
  await value.fill("102 m");
  await expect(h.getByText("That is not a number")).toBeVisible();
  await expect(h.getByRole("button", { name: "Host this quiz" })).toBeDisabled();
  await unit.pressSequentially("m");
  await expect(h.getByText("That is not a number")).toBeHidden();
  await expect(h.getByRole("button", { name: "Host this quiz" })).toBeEnabled();
  await unit.pressSequentially("eter");
  await expect(value).toHaveValue("102");
  await expect(h.getByText("That is not a number")).toBeHidden();
  await expect(h.getByRole("button", { name: "Host this quiz" })).toBeEnabled();
});

test("a ready-made quiz back from a backup is not offered again, and an added one is in sight", async ({ room }) => {
  const h = await room.open();
  await write(h, "Mine", Array.from({ length: 3 }, (_, i) => `Q${i}?\n* yes\n- no`).join("\n\n"));
  await h.goto("/library");
  const add = h.getByRole("button", { name: "Add Do you know your otters?" });
  const quiz = h.getByRole("heading", { name: "Do you know your otters?" });
  await add.click();
  await expect(quiz).toBeVisible();
  const saved = h.waitForEvent("download");
  await h.getByRole("button", { name: "Download all quizzes" }).click();
  const path = await (await saved).path();
  const row = h.getByRole("listitem").filter({ has: quiz });
  await row.getByRole("button", { name: /^More/ }).click();
  await row.getByRole("button", { name: "Delete" }).click();
  await row.getByRole("button", { name: "Really delete?" }).click();
  await expect(quiz).toHaveCount(0);
  await expect(add).toBeVisible();
  await h.getByLabel("Import a quiz file").setInputFiles(path);
  await expect(quiz).toBeVisible();
  await expect(add).toHaveCount(0);
});

test("a mixed round out of the other quizzes", async ({ room }) => {
  const h = await room.open();
  await write(h, "Mix", "One?\n* yes\n- no");
  await h.getByRole("button", { name: "From another quiz" }).click();
  const dialog = h.getByRole("dialog", { name: "From another quiz" });
  await dialog.getByRole("button", { name: "Tick 5 at random" }).click();
  await expect(dialog.getByText(/ ticked$/).first()).toBeVisible();
  await dialog.getByRole("button", { name: "Tick 5 at random" }).click();
  await accessible(h, "ticked at random");
  await dialog.getByRole("button", { name: "Add 10 questions" }).click();
  const strip = h.getByRole("navigation", { name: "Questions" }).getByRole("listitem");
  await expect(strip).toHaveCount(11);
  // Only out of what the search shows, and no more than there are.
  await h.getByRole("button", { name: "From another quiz" }).click();
  await dialog.getByLabel("Search questions").fill("no such question");
  await expect(dialog.getByRole("button", { name: /at random/ })).toBeDisabled();
});

test("a quiz as text, to change elsewhere and paste back", async ({ room }) => {
  const h = await room.open();
  await write(h, "Words", "How deep?\n~ 12 m\n! 30 double\n\n# Break\n> Get a drink");
  // The same in every browser, also one that keeps its clipboard shut.
  await h.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: async (text: string) => void Object.assign(window, { copied: text }) } }));
  await h.goto("/library");
  await h.getByRole("button", { name: "More: Words" }).click();
  await h.getByRole("button", { name: "Copy as text" }).click();
  await expect(h.getByText("Copied, without pictures and sounds.")).toBeVisible();
  expect(await h.evaluate(() => (window as unknown as { copied: string }).copied)).toBe("How deep?\n~ 12 m\n! 30 double\n\n# Break\n> Get a drink");
  await accessible(h, "a quiz copied as text");
});

test("the back button loses nothing", async ({ room }) => {
  const h = await room.open();
  await write(h, "Mine", "One?\ntrue");
  await h.goto("/library");
  await h.getByRole("link", { name: "Edit" }).first().click();
  await expect(h.getByLabel("Quiz title")).toHaveValue("Mine");
  await h.evaluate(() => {
    const store = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
    addEventListener("roomy", () => { Storage.prototype.setItem = store; });
  });
  await h.getByLabel("Quiz title").fill("Mine, but better");
  await expect(h.locator("p[role=alert]")).toBeVisible();
  await h.goBack();
  await expect(h.getByText("Your last edit of “Mine, but better” was not saved.")).toBeVisible();
  await accessible(h, "a lost edit");
  await h.getByRole("button", { name: "Save it now" }).click();
  await expect(h.locator("p[role=alert]")).toBeVisible();
  // The editor goes on with that version, and still does not lose it.
  await h.getByRole("link", { name: "Edit" }).first().click();
  await expect(h.getByLabel("Quiz title")).toHaveValue("Mine, but better");
  await h.getByLabel("Description").fill("By us");
  await expect(h.locator("p[role=alert]")).toBeVisible();
  await h.goBack();
  await expect(h.getByText("Your last edit of “Mine, but better” was not saved.")).toBeVisible();
  await h.evaluate(() => dispatchEvent(new Event("roomy")));
  await h.getByRole("button", { name: "Save it now" }).click();
  await expect(h.getByRole("heading", { name: "Mine, but better" })).toBeVisible();
  await expect(h.getByText("By us")).toBeVisible();
  await expect(h.getByText("was not saved")).toBeHidden();

  // A picture that is still on its way comes along too, and so does text that was not added yet.
  await h.getByRole("link", { name: "Edit" }).first().click();
  await expect(h.getByLabel("Quiz title")).toHaveValue("Mine, but better");
  await h.evaluate(() => {
    const decode = window.createImageBitmap.bind(window);
    window.createImageBitmap = (async (...args: Parameters<typeof decode>) => {
      await new Promise((done) => setTimeout(done, 1000));
      return decode(...args);
    }) as typeof window.createImageBitmap;
  });
  await h.getByRole("button", { name: "Paste questions" }).click();
  await h.getByLabel("Questions as text").fill("Unfinished");
  await h.getByRole("button", { name: "Cancel" }).click();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await h.locator("input[accept^=image]").first().setInputFiles({ name: "dot.png", mimeType: "image/png", buffer: png });
  await expect(h.getByText("Shrinking…")).toBeVisible();
  await h.goBack();
  await expect(h.getByRole("heading", { name: "Your quizzes" })).toBeVisible();
  await expect.poll(() => h.evaluate(() => localStorage.getItem("guyhoot:quizzes"))).toContain("data:image/");
  await h.getByRole("link", { name: "Edit" }).first().click();
  await expect(h.getByAltText("Chosen for this question")).toBeVisible();
  await h.getByRole("button", { name: "Paste questions" }).click();
  await expect(h.getByLabel("Questions as text")).toHaveValue("Unfinished");
});

test("adding questions one by one on a phone", async ({ room }) => {
  const h = await room.phone();
  await h.goto("/library");
  await h.getByRole("button", { name: "New quiz" }).click();
  await expect(h.getByLabel("Quiz title")).toBeVisible();
  // Going back and starting again does not pile up empty ones.
  const url = h.url();
  await h.goBack();
  await h.getByRole("button", { name: "New quiz" }).click();
  await expect(h).toHaveURL(url);
  const field = h.getByRole("textbox", { name: "Question", exact: true });
  await field.fill("One?");
  await h.getByRole("button", { name: "New one after this" }).click();
  await expect(field).toBeFocused();
  await expect(field).toBeInViewport();
  await field.fill("Two?");
  await h.getByRole("button", { name: "Add question" }).click();
  await field.fill("Three?");
  const list = h.getByRole("navigation", { name: "Questions" }).locator("li");
  await expect(list).toContainText(["One?", "Two?", "Three?"]);
  // More than one can come back.
  for (const left of [2, 1]) {
    await h.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(list).toHaveCount(left);
  }
  for (const back of [2, 3]) {
    await h.getByRole("button", { name: "Undo" }).click();
    await expect(list).toHaveCount(back);
  }
  await expect(list).toContainText(["One?", "Two?", "Three?"]);
});

test("practising survives a reload, and Back leads to the start of the quiz", async ({ room }) => {
  const h = await room.open();
  await write(h, "Again", "One?\n* yes\n- no\n\nTwo?\n* yes\n- no\n\nThree?\n* yes\n- no");
  await h.goto("/library");
  await h.getByRole("listitem").filter({ hasText: "Again" }).getByRole("button", { name: "Share" }).click();
  const link = await h.getByLabel("Link to this quiz").inputValue();
  await h.goto("/library");
  await h.goto(link);
  await h.getByRole("button", { name: "Practise alone" }).click();
  await h.getByRole("button", { name: "yes" }).click();
  await h.getByRole("button", { name: "Next question" }).click();
  await expect(h.getByRole("heading", { name: "Two?" })).toBeVisible();
  await h.reload();
  await expect(h.getByRole("heading", { name: "Two?" })).toBeVisible();
  await h.goBack();
  await expect(h.getByRole("heading", { name: "Again" })).toBeVisible();
  await h.goForward();
  await h.getByRole("button", { name: "no" }).click();
  await h.reload();
  await h.getByRole("button", { name: "Next question" }).click();
  await h.getByRole("button", { name: "yes" }).click();
  await h.getByRole("button", { name: "See how you did" }).click();
  await expect(h.getByRole("heading", { name: "2 of 3" })).toBeVisible();
  await h.getByRole("link", { name: "Your quizzes" }).click();
  await expect(h.getByRole("heading", { name: "Your quizzes" })).toBeVisible();
  await h.goBack();
  await expect(h.getByRole("heading", { name: "One?" })).toBeVisible();
});

test("without any storage someone can still play along, and is told why there are no quizzes", async ({ room }) => {
  const p = await room.phone();
  await p.addInitScript(() => {
    for (const name of ["localStorage", "sessionStorage"]) Object.defineProperty(window, name, { get: () => { throw new Error("SecurityError"); } });
  });
  await p.goto("/");
  await expect(p.getByLabel("Got a PIN?")).toBeVisible();
  await p.goto("/play/123456");
  await expect(p.getByRole("heading", { name: "Something fell in the water" })).toHaveCount(0);
  await expect(p.getByRole("link", { name: /./ }).first()).toBeVisible();
  await p.goto("/library");
  await expect(p.getByRole("heading", { name: "This browser may not remember anything" })).toBeVisible();
});

test("a damaged library is not written over, and can be saved before starting again", async ({ room }) => {
  const h = await room.open();
  await write(h, "Alive", "One?\n* yes\n- no");
  const pin = await room.host(h, "Alive");
  await room.join(pin, "Ann");
  await start(h);
  await end(h);
  await expect(h.getByRole("button", { name: "Download results" })).toBeVisible();
  await h.evaluate(() => localStorage.setItem("guyhoot:quizzes", '[{"id":"mine","ti'));
  await h.reload();
  // The result of the game is still there.
  await expect(h.getByRole("button", { name: "Download results" })).toBeVisible();
  await h.goto("/library");
  await expect(h.getByRole("heading", { name: "Your quizzes cannot be read" })).toBeVisible();
  await accessible(h, "damaged library");
  const saving = h.waitForEvent("download");
  await h.getByRole("button", { name: "Save what is left" }).click();
  expect(await readFile(await (await saving).path(), "utf8")).toBe('[{"id":"mine","ti');
  await h.getByRole("button", { name: "Start again without them" }).click();
  await h.getByRole("button", { name: "Erase it and start again?" }).click();
  await expect(h.getByRole("button", { name: "New quiz" })).toBeVisible();
});

test("removing with the keyboard goes on to the next one, also in a dialog", async ({ room }) => {
  const h = await room.open();
  await write(h, "Next one", "One?\n* a\n- b\n- c\n- d");
  const press = async (name: string) => { await h.getByRole("button", { name, exact: true }).focus(); await h.keyboard.press("Enter"); };
  await press("Remove option 4");
  await expect(h.getByRole("button", { name: "Remove option 3" })).toBeFocused();
  const pin = await room.host(h, "Next one");
  for (const name of ["Ann", "Bo"]) await room.join(pin, name);
  await start(h);
  await h.getByRole("button", { name: "let someone in, or out" }).click();
  // A button that asks twice ignores what comes too soon.
  await h.waitForTimeout(700);
  await press("Remove Ann");
  await h.waitForTimeout(700);
  await h.keyboard.press("Enter");
  await expect(h.getByRole("dialog").getByRole("listitem")).toHaveCount(1);
  await expect(h.getByRole("button", { name: "Remove Bo" })).toBeFocused();
});

test("one damaged game does not take the library along", async ({ room }) => {
  const h = await room.open();
  await write(h, "Whole", "One?\n* yes\n- no");
  await h.evaluate(() => {
    localStorage.setItem("guyhoot:game:999999", '{"pin":"99');
    localStorage.setItem("guyhoot:game:999998", "null");
    localStorage.setItem("guyhoot:game:999997", '{"pin":"999997"}');
    localStorage.setItem("guyhoot:me", "{");
  });
  const pin = await room.host(h, "Whole");
  await room.join(pin, "Ann");
  await start(h);
});

test("a double click opens one game", async ({ room }) => {
  const h = await room.open();
  await write(h, "Twice", "One?\n* yes\n- no");
  await h.goto("/library");
  const games = () => h.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("guyhoot:game:")).length);
  const before = await games();
  await h.getByRole("listitem").filter({ hasText: "Twice" }).getByRole("button", { name: "Host" }).dblclick();
  await h.waitForURL(/\/host\/\d{6}/);
  await expect(h.getByRole("button", { name: "Start" })).toBeVisible();
  expect(await games()).toBe(before + 1);
});

test("practising starts again when the quiz was changed meanwhile", async ({ room }) => {
  const h = await room.open();
  await write(h, "Moving", "One?\n* yes\n- no\n\nTwo?\n* yes\n- no\n\nThree?\n* yes\n- no");
  const id = await h.evaluate(() => (JSON.parse(localStorage.getItem("guyhoot:quizzes")!) as { id: string; title: string }[]).find((q) => q.title === "Moving")!.id);
  const p = await room.phone();
  await p.goto(`/practice/${id}`);
  for (let i = 0; i < 2; i++) {
    await p.getByRole("button", { name: "yes" }).click();
    await p.getByRole("button", { name: "Next question" }).click();
  }
  await expect(p.getByRole("heading", { name: "Three?" })).toBeVisible();
  await h.goto(`/edit/${id}`);
  await h.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(h.getByText("Saved", { exact: true })).toBeVisible();
  await expect.poll(() => h.evaluate(() => localStorage.getItem("guyhoot:quizzes")!.includes("One?"))).toBe(false);
  await p.getByRole("button", { name: "yes" }).click();
  await p.reload();
  await expect(p.getByRole("heading", { name: "Two?" })).toBeVisible();
});

test("after a key press the focus does not land on a button that does something else", async ({ room }) => {
  const h = await room.open();
  await write(h, "Safe", "One?\n* yes\n- no\n\nTwo?\n* yes\n- no\n\nThree?\n* yes\n- no");
  const active = () => h.evaluate(() => document.activeElement!.tagName + ":" + (document.activeElement!.matches("button") ? document.activeElement!.textContent : ""));
  await h.getByRole("button", { name: "Delete", exact: true }).focus();
  await h.keyboard.press("Enter");
  await expect(h.getByRole("button", { name: /1\. .*One\?/ })).toHaveCount(0);
  await expect.poll(active).toMatch(/^(MAIN:|BUTTON:(Delete|Undo))$/);

  const pin = await room.host(h, "Safe");
  await h.getByLabel("Play in teams").selectOption("2");
  const ann = await room.join(pin, "Ann");
  const team = ann.getByRole("button", { name: /^Shell/ });
  await team.focus();
  await ann.keyboard.press("Enter");
  await h.getByLabel("Play in teams").selectOption("0");
  await expect(team).toHaveCount(0);
  await ann.waitForTimeout(200);
  expect(await ann.evaluate(() => document.activeElement!.matches("button"))).toBe(false);
});

test("trying one question from the editor, of every type", async ({ room }) => {
  const h = await room.open({ width: 390, height: 844 });
  await write(h, "Tried", "One?\n* yes\n- no\n\nWho?\n= owl\n\nHow many?\n~ 100\n\nIn order?\n+ a\n+ b\n+ c\n\nFeel?\n- good\n- fine\n\nWord?\n?\n\n# Welcome\n> Hello");
  const pick = (name: RegExp) => h.getByRole("navigation", { name: "Questions" }).getByRole("button", { name }).click();
  const phone = h.getByRole("dialog", { name: "On a phone" });
  const attempt = async (name: RegExp, act: () => Promise<void>, then: string | RegExp) => {
    await pick(name);
    await h.getByRole("button", { name: "Try it" }).click();
    await act();
    await expect(phone.getByText(then).first()).toBeVisible();
    await fits(h);
  };
  await attempt(/One\?/, () => phone.getByRole("button", { name: "no" }).click(), "yes");
  await accessible(h, "trying a question");
  await phone.getByRole("button", { name: "Once more" }).click();
  await phone.getByRole("button", { name: "yes" }).click();
  await expect(phone.getByRole("heading", { name: "Spot on" })).toBeVisible();
  await phone.getByRole("button", { name: "Close" }).click();
  await expect(phone).toHaveCount(0);
  const typed = (text: string) => async () => {
    await phone.getByRole("textbox").fill(text);
    await phone.getByRole("button", { name: "Send" }).click();
  };
  const close = () => phone.getByRole("button", { name: "Close" }).click();
  await attempt(/Who\?/, typed("owl"), "Spot on"); await close();
  await attempt(/How many\?/, typed("90"), /100/); await close();
  await attempt(/In order\?/, async () => {
    for (const name of ["a", "b", "c"]) await phone.getByRole("button", { name: new RegExp(`${name}$`) }).click();
    await phone.getByRole("button", { name: "Send" }).click();
  }, "Spot on"); await close();
  await attempt(/Feel\?/, () => phone.getByRole("button", { name: "good" }).click(), /./); await close();
  await attempt(/Word\?/, typed("sun"), /./); await close();
  await attempt(/Welcome/, async () => {}, "Hello"); await close();
  // Nothing of it is kept.
  await h.getByRole("button", { name: "Add question" }).click();
  await expect(h.getByRole("button", { name: "Try it" })).toBeDisabled();
});
