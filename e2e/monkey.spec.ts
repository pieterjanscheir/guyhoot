/** Clicks around without a plan, as host and as player. The room fails on script errors and on pages that scroll sideways. */
import type { Page } from "@playwright/test";
import { expect, fits, start, test, write } from "./room";

const LONG = "meervoudigepersoonlijkheidsstoornissen";
const TYPED = ["Ann", "", "3,5", "-12", "😀😀", LONG.repeat(3), "<b>x</b>", "123456"];
/** Mostly the same walk every time. Another number is another walk. */
const SEED = Number(process.env.MONKEY_SEED ?? 1);
const STEPS = Number(process.env.MONKEY_STEPS ?? 150);

/** Always the same row of numbers for a seed, so a failure can be played again. */
function dice(seed: number) {
  let at = seed;
  return (sides: number) => {
    at = (at * 1103515245 + 12345) % 2147483648;
    return Math.floor((at / 2147483648) * sides);
  };
}

async function poke(page: Page, roll: ReturnType<typeof dice>): Promise<string> {
  const top = page.locator("dialog[open]").last();
  const root = (await top.count()) ? top : page.locator("body");
  const all = await root.locator("button:enabled, a, input, select, textarea, summary").filter({ visible: true }).all();
  const target = all[roll(all.length)];
  if (!target) return "nothing";
  const [tag, type, name, href] = await target.evaluate((e) => [e.tagName, (e as HTMLInputElement).type, (e.getAttribute("aria-label") ?? e.textContent ?? "").slice(0, 40), (e as HTMLAnchorElement).href]);
  const quick = { timeout: 800 };
  if (href && !href.startsWith(new URL(page.url()).origin)) return "elsewhere";
  if (tag === "SELECT") await target.selectOption({ index: roll(await target.locator("option").count()) }, quick);
  else if (tag === "TEXTAREA" || (tag === "INPUT" && !/checkbox|radio|file|range/.test(type!))) await target.fill(TYPED[roll(TYPED.length)]!, quick);
  else if (type !== "file") await target.click(quick);
  return `${tag} ${name}`;
}

/** The page for errors catches what breaks, so a script error alone does not tell. */
async function whole(page: Page, steps: string[]) {
  const trail = steps.slice(-12).join("\n");
  await expect(page.locator("body"), trail).not.toContainText(/Something fell in the water|in het water gevallen/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), trail).toBeLessThanOrEqual(0);
}

for (const [name, size] of Object.entries({ laptop: { width: 1280, height: 720 }, phone: { width: 320, height: 568 } }))
  test(`a monkey on a ${name}`, async ({ room, browserName }) => {
    test.skip(browserName !== "chromium", "One monkey is enough.");
    test.setTimeout(180_000);
    const roll = dice(SEED);
    const page = await room.open(size);
    await page.goto("/library");
    const steps: string[] = [`seed ${SEED}`];
    for (let i = 0; i < STEPS; i++) {
      // A button that is gone or covered by now is no mistake.
      steps.push(roll(40) === 0 ? await page.reload().then(() => "reload") : await poke(page, roll).catch(() => "missed"));
      // Every walk comes past a game with players in it.
      if (i === 60) {
        await page.goto("/library");
        await page.getByRole("button", { name: /^(Host|Spelen)$/ }).and(page.locator(":enabled")).first().click();
        await page.waitForURL(/host\/\d/);
      }
      const pin = /host\/(\d{6})/.exec(page.url())?.[1];
      if (pin && (i === 60 || roll(8) === 0)) {
        const player = await room.phone();
        await player.goto(`/play/${pin}`);
        for (let j = 0; j < 6; j++) {
          steps.push(`player: ${await poke(player, roll).catch(() => "missed")}`);
          await whole(player, steps);
        }
        await player.close();
      }
      await whole(page, steps);
    }
  });

test("the longest words stay on the screen", async ({ room }) => {
  const h = await room.open();
  await write(h, LONG.repeat(2), [`${LONG}?\n= ${LONG.repeat(2)}`, `${LONG.repeat(3)}\n~ 123456789.5 ${LONG.slice(0, 12)}`, `${LONG}\n* ${LONG}\n- ${LONG.repeat(2)}`, `${LONG}\n+ ${LONG}\n+ ${LONG.repeat(2)}\n+ Z${LONG}`, `# ${LONG.repeat(2)}`].join("\n\n"));
  const pin = await room.host(h, LONG);
  const p = await room.join(pin, "W".repeat(16));
  await p.setViewportSize({ width: 320, height: 568 });
  const everywhere = async () => {
    for (const width of [320, 768, 1280]) {
      await h.setViewportSize({ width, height: 720 });
      await fits(h);
    }
    await fits(p);
  };
  await everywhere();
  await start(h);
  const on = h.getByRole("banner").getByRole("button", { name: /Skip ahead|Close question|Standings|Next|Final results/ });
  const over = h.getByRole("button", { name: "Play again" });
  while (true) {
    await expect(on.or(over)).toBeVisible();
    await everywhere();
    if (await over.isVisible()) break;
    const now = await h.getByRole("banner").innerText();
    await on.click();
    await expect(h.getByRole("banner")).not.toHaveText(now, { useInnerText: true });
  }
});
