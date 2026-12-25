import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";

const PHONE = { width: 360, height: 740 };

type Room = {
  /** A new tab. All tabs of one test share their storage, like a host and phones share a server. */
  open: (size?: { width: number; height: number }) => Promise<Page>;
  phone: () => Promise<Page>;
  /** Opens a lobby from the library and returns its PIN. */
  host: (page: Page, title: string) => Promise<string>;
  join: (pin: string, name: string) => Promise<Page>;
};

/** Every test also fails on script errors and on pages that scroll sideways. */
export const test = base.extend<{ room: Room }>({
  room: async ({ context }, provide) => {
    const errors: string[] = [];
    const pages: Page[] = [];
    const open: Room["open"] = async (size = { width: 1280, height: 720 }) => {
      const page = await context.newPage();
      // WebKit reports a page load that is cut short by going elsewhere as an error.
      page.on("pageerror", (e) => { if (!/_rsc=.*access control checks/.test(e.message)) errors.push(e.message); });
      // What next.config.ts does not allow a page to load.
      page.on("console", (m) => { if (/Content.Security.Policy/i.test(m.text())) errors.push(m.text()); });
      await page.setViewportSize(size);
      pages.push(page);
      return page;
    };
    const phone = () => open(PHONE);
    await provide({
      open,
      phone,
      host: async (page, title) => {
        await page.goto("/library");
        await page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: title }) }).getByRole("button", { name: "Host" }).click();
        await page.waitForURL(/\/host\/\d{6}/);
        return page.url().split("/").pop()!;
      },
      join: async (pin, name) => {
        const page = await phone();
        await page.goto(`/play/${pin}`);
        await page.getByLabel("Your name").fill(name);
        await page.getByRole("button", { name: "Take a seat" }).click();
        await expect(page.getByText(`You’re in, ${name}`)).toBeVisible();
        return page;
      },
    });
    for (const page of pages) if (!page.isClosed()) await fits(page);
    expect(errors).toEqual([]);
  },
});

export async function fits(page: Page) {
  const { over, out } = await page.evaluate(() => ({
    over: document.documentElement.scrollWidth - innerWidth,
    out: [...document.querySelectorAll("main *, header *, dialog *")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).filter((e) => !e.closest("svg, [aria-hidden]")).slice(0, 5).map((e) => `${e.tagName} ${e.className} ${e.textContent?.slice(0, 30)}`),
  }));
  expect(over, `${page.url()} scrolls sideways:\n${out.join("\n")}`).toBeLessThanOrEqual(0);
}

/** A new quiz made from pasted text, ready to host. */
export async function write(h: Page, title: string, questions: string) {
  await h.goto("/library");
  await h.getByRole("button", { name: "New quiz" }).click();
  await h.getByLabel("Quiz title").fill(title);
  await h.getByRole("button", { name: /Paste questions/ }).click();
  await h.getByLabel("Questions as text").fill(questions);
  await h.getByRole("dialog").getByRole("button", { name: /^Add/ }).click();
  await expect(h.getByRole("dialog")).toHaveCount(0);
  await expect(h.getByText("Saved", { exact: true })).toBeVisible();
}

export const start = (h: Page) => h.getByRole("button", { name: "Start", exact: true }).click();

/** The choices in the lobby that not every game needs. */
export const rules = (h: Page) => h.getByRole("button", { name: "Rules" }).click();

export async function end(h: Page) {
  await h.getByRole("button", { name: "End game" }).click();
  await h.getByRole("button", { name: "End it now?" }).click();
}

/** WCAG A and AA, on the screen as it is now. */
export async function accessible(page: Page, name: string) {
  // A colour halfway a transition is nobody's choice.
  await page.emulateMedia({ reducedMotion: "reduce" });
  // Between two pages Next swaps the title, and for a moment there is none.
  await expect(page).toHaveTitle(/./);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect.soft(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), name).toEqual([]);
  await fits(page);
}

export { expect };
