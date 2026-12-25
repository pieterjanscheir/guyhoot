/** On a real Convex server: every device has its own storage, as in a real room. */
import type { Browser, Page } from "@playwright/test";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import { expect, start, test, write } from "./room";

async function device(browser: Browser, baseURL: string): Promise<Page> {
  const context = await browser.newContext({ baseURL, viewport: { width: 360, height: 740 } });
  return context.newPage();
}

async function sit(page: Page, pin: string, name: string) {
  await page.goto(`/play/${pin}`);
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Take a seat" }).click();
  await expect(page.getByText(`You’re in, ${name}`)).toBeVisible();
}

test("separate devices play one game, and a stranger cannot host it", async ({ room, browser, baseURL }) => {
  const h = await room.open();
  await write(h, "Real", "First?\n* yes\n- no\n\nSecond?\n= owl");
  const pin = await room.host(h, "Real");
  const [ann, bo] = [await device(browser, baseURL!), await device(browser, baseURL!)];
  await Promise.all([sit(ann, pin, "Ann"), sit(bo, pin, "Bo")]);
  await expect(h.getByText("2 otters in the water")).toBeVisible();
  const stranger = await device(browser, baseURL!);
  await stranger.goto(`/host/${pin}`);
  await expect(stranger.getByText("This game is gone")).toBeVisible();

  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();
  await ann.getByRole("button", { name: "yes" }).click();
  await expect(ann.getByText("Answer’s in")).toBeVisible();
  await ann.reload();
  await expect(ann.getByText("Answer’s in")).toBeVisible();
  await expect(ann.getByText("Spot on")).toHaveCount(0);
  await bo.getByRole("button", { name: "no" }).click();
  await expect(ann.getByText("Spot on")).toBeVisible();
  await expect(bo.getByText(/shells behind Ann/)).toBeVisible();
  await h.getByRole("button", { name: "Standings" }).click();
  await h.getByRole("button", { name: /Next/ }).click();
  await h.getByRole("button", { name: "Skip ahead" }).click();
  await ann.getByLabel("Your answer").fill("OWL");
  await ann.getByRole("button", { name: "Send" }).click();
  await bo.getByLabel("Your answer").fill("fox");
  await bo.getByRole("button", { name: "Send" }).click();
  await h.getByRole("button", { name: "Final results" }).click();
  await expect(h.getByText("Ann takes the crown")).toBeVisible();
  await expect(bo.getByText("2nd")).toBeVisible();
});

test("the first phone to scan the code is the remote control, and no other", async ({ room, browser, baseURL }) => {
  const h = await room.open();
  await write(h, "Remote", "First?\n* yes\n- no");
  const pin = await room.host(h, "Remote");
  await sit(await device(browser, baseURL!), pin, "Ann");
  await h.getByRole("button", { name: "Remote control" }).click();
  const link = (await h.getByRole("link", { name: "Open the remote control" }).getAttribute("href"))!;
  const [mine, late] = [await device(browser, baseURL!), await device(browser, baseURL!)];
  await mine.goto(link);
  await expect(h.getByText("Your phone is connected")).toBeVisible();
  await late.goto(link);
  await expect(late.getByText("That code does not work any more")).toBeVisible();
  await mine.getByRole("button", { name: "Start" }).click();
  await expect(mine.getByText("yes")).toBeVisible();
  await expect(h.getByRole("button", { name: "Skip ahead" })).toBeAttached();
  await h.getByRole("button", { name: "Disconnect the phone" }).click();
  await expect(mine.getByText("This phone is not the remote control")).toBeVisible();
});

test("a full room joins and answers at the same moment", async () => {
  test.setTimeout(90_000);
  const url = process.env.E2E_CONVEX_URL!;
  const hex = (length: number) => Array.from({ length }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  const look = { body: 0, eyes: 0, hat: 0 };
  const owner = hex(48);
  const host = new ConvexHttpClient(url);
  await host.mutation(api.quizzes.seed, { owner });
  const pin = await host.mutation(api.games.create, { owner, quizId: "sample-belgium" });
  const phones = Array.from({ length: 45 }, (_, i) => ({ id: hex(24), name: `Owl ${i}`, client: new ConvexHttpClient(url) }));

  /** As the app does: the server may be busy for a moment. */
  const patiently = async <T>(what: () => Promise<T>): Promise<T> => {
    for (let wait = 200; ; wait *= 2)
      try {
        return await what();
      } catch (e) {
        if (wait > 5000) throw e;
        await new Promise((done) => setTimeout(done, wait * (0.5 + Math.random())));
      }
  };
  await Promise.all(phones.map((p) => patiently(() => p.client.mutation(api.games.join, { pin, id: p.id, name: p.name, look }))));
  const game = async () => (await host.query(api.games.host, { owner, pin }))!;
  expect(Object.keys((await game()).players)).toHaveLength(45);

  for (let i = 0; i < 2; i++) {
    const { phase, index } = await game();
    await host.mutation(api.games.advance, { owner, pin, from: { phase, index } });
  }
  const began = Date.now();
  const results = await Promise.allSettled(phones.map((p, i) =>
    p.client.mutation(api.games.answer, { pin, playerId: p.id, questionId: "b1", choices: [i % 3 ? "c" : "a"], text: "", bigHoot: false })));
  // Answering must work the first time: nobody taps twice.
  expect(results.filter((r) => r.status === "rejected")).toEqual([]);
  console.log(`45 answers in ${Date.now() - began} ms`);
  // The last answer closes the question, long before its time is up.
  await expect.poll(async () => (await game()).phase).toBe("reveal");
  const done = await game();
  expect(Object.keys(done.answers.b1!)).toHaveLength(45);
  expect(Object.values(done.players).filter((p) => p.correctCount === 1)).toHaveLength(30);
});

test("a quiz shared with someone else", async ({ room, browser, baseURL }) => {
  const h = await room.open();
  await write(h, "For you", "First?\n* yes\n- no");
  await h.goto("/library");
  await h.getByRole("listitem").filter({ hasText: "For you" }).getByRole("button", { name: "Share" }).click();
  const link = await h.getByRole("dialog").getByLabel("Link to this quiz").inputValue();
  // Someone who has never been here before.
  const friend = await device(browser, baseURL!);
  await friend.goto(link);
  await friend.getByRole("button", { name: "Add to my quizzes" }).click();
  await friend.waitForURL("**/library");
  await expect(friend.getByRole("heading", { name: "For you" })).toBeVisible();
  await expect(friend.getByRole("link", { name: "Edit" })).toHaveCount(4);
  await h.getByRole("button", { name: "Stop sharing" }).click();
  await h.getByRole("button", { name: "Stop, and delete the scores?" }).click();
  await expect(h.getByRole("dialog")).toHaveCount(0);
  await friend.goto(link);
  await expect(friend.getByText("This quiz is not shared any more")).toBeVisible();
});

test("a picture as an answer reaches every phone", async ({ room, browser, baseURL }) => {
  const h = await room.open();
  await write(h, "Dots", "Which one?\n* Dot\n- Nothing");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await h.getByLabel("Picture for option 1").setInputFiles({ name: "dot.png", mimeType: "image/png", buffer: png });
  await h.getByRole("textbox", { name: "Option 1" }).fill("");
  await h.getByRole("button", { name: "Host" }).click();
  await h.waitForURL(/\/host\/\d{6}/);
  const ann = await device(browser, baseURL!);
  await sit(ann, h.url().split("/").pop()!, "Ann");
  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();
  const picture = ann.getByRole("img", { name: "Picture 1" });
  await expect(picture).toHaveAttribute("src", /^http.*\/api\/storage\//);
  // Loaded, and not only asked for.
  await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await ann.getByRole("button", { name: /Picture 1/ }).click();
  await expect(ann.getByText("Spot on")).toBeVisible();
});

/** A line that can be cut and come back, as on bad Wi-Fi. */
async function line(page: Page) {
  let up = true;
  let open: { close: () => Promise<void> }[] = [];
  await page.routeWebSocket(/./, (socket) => {
    if (!up) return void socket.close();
    open.push(socket, socket.connectToServer());
  });
  return {
    cut: async () => {
      up = false;
      const all = open;
      open = [];
      await Promise.all(all.map((one) => one.close()));
    },
    mend: () => { up = true; },
  };
}

test("bad Wi-Fi: an answer, a late one and a click of the host get through once", async ({ room, browser, baseURL }) => {
  test.setTimeout(90_000);
  const h = await room.open();
  const wire = await line(h);
  await write(h, "Wifi", "First?\n* yes\n- no\n\nSecond?\n* yes\n- no\n\nThird?\n* yes\n- no");
  const pin = await room.host(h, "Wifi");
  const [ann, bo] = [await device(browser, baseURL!), await device(browser, baseURL!)];
  const wifi = await line(ann);
  await Promise.all([sit(ann, pin, "Ann"), sit(bo, pin, "Bo")]);
  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();
  const lost = (page: Page) => page.getByText("Connection lost");

  // Back in time: the answer still counts.
  await expect(ann.getByRole("button", { name: "yes" })).toBeVisible();
  await wifi.cut();
  await ann.getByRole("button", { name: "yes" }).click();
  await expect(lost(ann)).toBeVisible();
  await expect(h.getByText("0 of 2")).toBeVisible();
  wifi.mend();
  await expect(ann.getByText("Answer’s in")).toBeVisible({ timeout: 20_000 });
  await expect(lost(ann)).toBeHidden();
  await bo.getByRole("button", { name: "no" }).click();
  await expect(ann.getByText("Spot on")).toBeVisible();

  // The host clicks twice while away: one step, not two.
  await expect(h.getByRole("button", { name: "Standings" })).toBeVisible();
  await wire.cut();
  await expect(lost(h)).toBeVisible();
  await h.getByRole("button", { name: "Standings" }).click();
  await h.keyboard.press("ArrowRight");
  wire.mend();
  await expect(h.getByRole("button", { name: /Next/ })).toBeVisible({ timeout: 20_000 });
  await expect(lost(h)).toBeHidden();
  await h.getByRole("button", { name: /Next/ }).click();
  await h.getByRole("button", { name: "Skip ahead" }).click();

  // Back too late: the phone says so and goes along with the rest.
  await expect(ann.getByRole("button", { name: "yes" })).toBeVisible();
  await wifi.cut();
  await ann.getByRole("button", { name: "yes" }).click();
  await bo.getByRole("button", { name: "yes" }).click();
  await expect(h.getByText("1 of 2")).toBeVisible();
  await h.getByRole("button", { name: "Close question" }).click();
  await expect(bo.getByText("Spot on")).toBeVisible();
  wifi.mend();
  await expect(lost(ann)).toBeHidden({ timeout: 20_000 });
  await expect(ann.getByText("Spot on")).toHaveCount(0);
  await expect(ann.getByText("Time flew by")).toBeVisible();
  await h.getByRole("button", { name: "Standings" }).click();
  await h.getByRole("button", { name: /Next/ }).click();
  await h.getByRole("button", { name: "Skip ahead" }).click();
  await ann.getByRole("button", { name: "yes" }).click();
  await expect(ann.getByText("Answer’s in")).toBeVisible();
});

test("leaving the editor on bad Wi-Fi waits for the save, and asks who does not want to", async ({ room }) => {
  const h = await room.open();
  const wire = await line(h);
  await write(h, "Slow", "One?\n* yes\n- no");
  await wire.cut();
  await h.getByLabel("Quiz title").fill("Slow but kept");
  let asked = 0;
  h.on("dialog", (d) => { asked++; void d.dismiss(); });
  const home = h.getByRole("link", { name: "otterquiz" });
  await home.click();
  expect(asked).toBe(0);
  await home.click();
  expect(asked).toBe(1);
  await expect(h.getByLabel("Quiz title")).toHaveValue("Slow but kept");
  // Once it is in, the page goes where the first click asked for.
  wire.mend();
  await h.waitForURL(/\/library/, { timeout: 30_000 });
  await expect(h.getByRole("heading", { name: "Slow but kept" })).toBeVisible();
});
