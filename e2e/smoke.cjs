/**
 * Plays through the app in a real browser: `npm run e2e`.
 * Always runs on browser storage, so it never touches a Convex project.
 */
const { spawn, spawnSync } = require("node:child_process");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const PORT = 3210;
const URL = `http://localhost:${PORT}`;
const PHONE = { width: 360, height: 740 };
// An empty value also wins from one in .env.local.
const env = { ...process.env, NEXT_PUBLIC_CONVEX_URL: "" };
const next = require.resolve("next/dist/bin/next");

const tests = {
  async "a game, the final screen and the next game"({ open, host, join }) {
    const h = await open();
    const pin = await host(h, "Belgium, more or less");
    const ann = await join(pin, "Ann");
    const bo = await join(pin, "Bo");
    await h.getByRole("button", { name: "Start", exact: true }).click();
    await h.getByRole("button", { name: "Skip ahead" }).click();
    await ann.getByRole("button", { name: "Three" }).click();
    await bo.getByRole("button", { name: "Two" }).click();
    await ann.getByText("Spot on").waitFor();
    await bo.getByText("Not this time").waitFor();
    await end(h);
    await h.getByText("rules the roost").waitFor();
    await ann.getByText("1st").waitFor();

    await h.getByRole("button", { name: "Play again" }).click();
    await ann.getByRole("button", { name: "Join the next game" }).click();
    await ann.getByText("You’re in, Ann").waitFor();
    assert.notEqual(ann.url().split("/").pop(), pin);
    await h.getByText("1 owl in the tree").waitFor();
  },

  async "a lobby the host leaves, and returns to"({ open, host, join }) {
    const h = await open();
    const first = await host(h, "Belgium, more or less");
    const ann = await join(first, "Ann");
    const bo = await join(first, "Bo");
    const second = await host(h, "Winter night quiz");
    await bo.getByRole("button", { name: "Join the next game" }).click();
    await bo.waitForURL(`**/play/${second}`);
    await h.goto(`${URL}/host/${first}`);
    await h.getByRole("button", { name: "Start", exact: true }).click();
    await ann.getByText("Question 1 of").waitFor();
    await bo.getByRole("button", { name: "Join the next game" }).click();
    await bo.waitForURL(`**/play/${first}`);
  },

  async "rounds prepared in advance"({ open, host, join }) {
    const h = await open();
    const first = await host(h, "Belgium, more or less");
    const second = await host(h, "Winter night quiz");
    await host(h, "Things developers argue about");
    const ann = await join(first, "Ann");
    assert.equal(await ann.getByRole("button", { name: "Join the next game" }).count(), 0);
    await h.goto(`${URL}/host/${first}`);
    await h.getByRole("button", { name: "Start", exact: true }).click();
    await end(h);
    await ann.getByRole("button", { name: "Join the next game" }).click();
    await ann.waitForURL(`**/play/${second}`);
    await ann.getByText("You’re in, Ann").waitFor();
  },

  async "removing a player and closing the door"({ open, host, join }) {
    const h = await open();
    const pin = await host(h, "Belgium, more or less");
    const ann = await join(pin, "Ann");
    await ann.getByRole("button", { name: "Leave the game" }).click();
    await h.getByText("0 owls in the tree").waitFor();
    await h.getByRole("button", { name: "Close the door" }).click();
    await ann.getByLabel("Your name").fill("Ann");
    await ann.getByRole("button", { name: "Take a seat" }).click();
    await ann.getByText("closed the door").waitFor();
  },

  async "teams and shuffle"({ open, host, join }) {
    const h = await open();
    const pin = await host(h, "Belgium, more or less");
    const ann = await join(pin, "Ann");
    await h.getByRole("combobox").selectOption("3");
    await ann.getByRole("button", { name: /Berry/ }).click();
    await ann.locator("[aria-pressed=true]", { hasText: "Berry" }).waitFor();
    await h.getByRole("button", { name: "Shuffle" }).click();
    await h.getByText("Shuffled").waitFor();
  },

  async "pasting, deleting and undoing questions"({ open }) {
    const h = await open(PHONE);
    await h.goto(`${URL}/library`);
    await h.getByRole("link", { name: "Edit" }).first().click();
    const list = h.getByRole("navigation", { name: "Questions" }).locator("li");
    await list.first().waitFor();
    const before = await list.allInnerTexts();
    await list.nth(1).getByRole("button").click();
    await h.getByRole("button", { name: "Delete", exact: true }).click();
    await h.getByText("Deleted:").waitFor();
    assert.equal(await list.count(), before.length - 1);
    await h.getByRole("button", { name: "Undo" }).click();
    assert.deepEqual(await list.allInnerTexts(), before);
  },

  async "a ready-made quiz"({ open, host }) {
    const h = await open(PHONE);
    await h.goto(`${URL}/library`);
    await h.getByRole("button", { name: "Add Christmas Eve quiz" }).click();
    await h.getByRole("heading", { name: "Christmas Eve quiz" }).waitFor();
    await host(h, "Christmas Eve quiz");
  },
};

async function end(h) {
  await h.getByRole("button", { name: "End game" }).click();
  await h.getByRole("button", { name: "End it now?" }).click();
}

/** Every test gets its own storage, shared by its host screen and phones. */
async function run(browser, test) {
  const context = await browser.newContext();
  context.setDefaultTimeout(10_000);
  const errors = [];
  const pages = [];
  const open = async (viewport = { width: 1280, height: 720 }) => {
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewportSize(viewport);
    pages.push(page);
    return page;
  };
  const host = async (page, title) => {
    await page.goto(`${URL}/library`);
    await page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: title }) }).getByRole("button", { name: "Host" }).click();
    await page.waitForURL(/\/host\/\d{6}/);
    return page.url().split("/").pop();
  };
  const join = async (pin, name) => {
    const page = await open(PHONE);
    await page.goto(`${URL}/play/${pin}`);
    await page.getByLabel("Your name").fill(name);
    await page.getByRole("button", { name: "Take a seat" }).click();
    await page.getByText(`You’re in, ${name}`).waitFor();
    return page;
  };
  try {
    await test({ open, host, join });
    for (const page of pages) {
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(wide <= 0, `${page.url()} is ${wide} px too wide`);
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function main() {
  const build = spawnSync(process.execPath, [next, "build"], { env, stdio: ["ignore", "ignore", "inherit"] });
  if (build.status !== 0) throw new Error("The build failed.");
  const server = spawn(process.execPath, [next, "start", "-p", String(PORT)], { env, stdio: "ignore" });
  let failed = 0;
  try {
    for (let i = 0; !(await fetch(URL).catch(() => null))?.ok; i++) {
      if (i === 60) throw new Error("The server did not start.");
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    const browser = await chromium.launch();
    for (const [name, test] of Object.entries(tests)) {
      try {
        await run(browser, test);
        console.log(`✓ ${name}`);
      } catch (e) {
        failed++;
        console.error(`✕ ${name}\n${e.message}`);
      }
    }
    await browser.close();
  } finally {
    server.kill();
  }
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
