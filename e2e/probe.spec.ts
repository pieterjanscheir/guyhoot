import { test } from "@playwright/test";

const VARIANTS: Record<string, string> = {
  as_is: "",
  no_scene: "[aria-hidden].fixed{display:none!important}",
  no_emoji: ".size-14{visibility:hidden!important}",
  no_buttons: "li .mt-auto{display:none!important}",
  no_cards: "main ul{display:none!important}",
};
test.describe.configure({ mode: "serial" });
for (const count of [3, 5, 7])
  for (const [name, css] of Object.entries(VARIANTS))
    test(`probe ${count} ${name}`, async ({ page }) => {
      test.setTimeout(25_000);
      let requests = 0;
      page.on("request", () => requests++);
      page.on("crash", () => console.log(`PROBE ${count} ${name} CRASH`));
      await page.setViewportSize({ width: 360, height: 740 });
      await page.addInitScript((style) => {
        document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = style; document.head.append(s); });
      }, css);
      await page.goto("/library");
      await page.evaluate((n) => {
        const all = Array.from({ length: n }, (_, i) => ({ id: `quiz${i}`, title: `Quiz ${i}`, description: "Some words here", emoji: "🧇", updatedAt: i, questions: [{ id: "1", type: "boolean", prompt: "p", seconds: 20, double: false, accepted: [], options: [{ id: "a", text: "True" }, { id: "b", text: "False" }], correct: ["a"] }] }));
        localStorage.setItem("guyhoot:quizzes", JSON.stringify(all));
      }, count);
      const times: string[] = [];
      try {
        const t0 = Date.now();
        await page.reload({ timeout: 8000 });
        times.push(`load ${Date.now() - t0}`);
        for (let i = 0; i < 5; i++) {
          const t = Date.now();
          await Promise.race([page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))), new Promise((_, no) => setTimeout(() => no(new Error("hang")), 4000))]);
          times.push(String(Date.now() - t));
          await page.waitForTimeout(300);
        }
      } catch (e) { times.push(`FAILED ${(e as Error).message.slice(0, 60)}`); }
      console.log(`PROBE ${count} ${name}: ${times.join(" ")} | requests ${requests}`);
    });
