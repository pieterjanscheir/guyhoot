import type { Page } from "@playwright/test";
import { dutch } from "../src/lib/dutch";
import { accessible, expect, test } from "./room";

// Without motion, or the colours are measured halfway a change.
test.use({ locale: "nl-BE", contextOptions: { reducedMotion: "reduce" } });

const english = Object.entries(dutch)
  .filter(([en, nl]) => en !== nl && /[a-z]{2}/.test(en.replace(/\{\w+\}/g, "")))
  .map(([en]) => `^${en.replace(/[\\^$.*+?()[\]|]/g, "\\$&").replace(/\{(n|total|gap|score)\}/g, "\\d+").replace(/\{\w+\}/g, ".+")}$`);

/** Looks at every text and label on the screen for one that should have been Dutch. */
async function allDutch(page: Page, where: string) {
  await expect(page.locator("html")).toHaveAttribute("lang", "nl");
  const left = await page.evaluate((patterns) => {
    const texts = new Set<string>();
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) if (!walk.currentNode.parentElement!.closest("script, style, [lang=en]")) texts.add(walk.currentNode.textContent!.trim());
    for (const el of document.querySelectorAll("[aria-label], [title], [placeholder]"))
      for (const name of ["aria-label", "title", "placeholder"]) texts.add(el.getAttribute(name) ?? "");
    return [...texts].filter((text) => patterns.some((p) => new RegExp(p, "s").test(text)));
  }, english);
  expect.soft(left, where).toEqual([]);
  await accessible(page, where);
}

test("a Dutch browser gets a Dutch game, from library to final screen", async ({ room }) => {
  test.slow(); // Reads every text of fifteen screens.
  const h = await room.open();
  await h.goto("/");
  await expect(h.getByRole("heading", { name: "Wie weet het?" })).toBeVisible();
  await allDutch(h, "front page");

  await h.goto("/library");
  await h.getByRole("button", { name: "Nieuwe quiz" }).click();
  await expect(h.getByText("Voor je kunt spelen")).toBeVisible();
  await expect(h.getByText("Vraag 1: schrijf de vraag.")).toBeVisible();
  await h.getByLabel("Titel van de quiz").fill("Onze quiz");
  await h.getByRole("button", { name: "Vragen plakken" }).click();
  const box = h.getByLabel("Vragen als tekst");
  await box.fill("Raar\n* een");
  await expect(h.getByText("Vraag 1 (Raar): heeft minstens twee opties nodig.")).toBeVisible();
  await allDutch(h, "paste box");
  await box.fill("Vliegen uilen?\nwaar\n\nHoe hoog?\n~ 102 m");
  await h.getByRole("button", { name: "2 vragen toevoegen" }).click();
  await expect(h.getByText("Bewaard", { exact: true })).toBeVisible();
  for (const type of ["Keuze", "Getypt antwoord", "Schatting", "Peiling", "Op volgorde", "Woordwolk", "Op de foto", "Dia", "Waar of niet waar"]) {
    await h.getByRole("group", { name: "Soort vraag" }).getByRole("button", { name: type }).click();
    await allDutch(h, `editor, ${type}`);
  }
  await h.getByRole("button", { name: "✓ Juist" }).waitFor();
  await h.getByRole("button", { name: "Speel deze quiz" }).click();
  await h.waitForURL(/\/host\/\d{6}/);
  await allDutch(h, "empty lobby");
  const p = await room.phone();
  await p.goto(`/play/${h.url().split("/").pop()}`);
  await allDutch(p, "join form");
  await p.getByLabel("Je naam").fill("Lotte");
  await p.getByRole("button", { name: "Ga zitten" }).click();
  await expect(p.getByText("Je doet mee, Lotte")).toBeVisible();
  await expect(h.getByText("1 otter in het water")).toBeVisible();
  await allDutch(h, "lobby");
  await allDutch(p, "phone in the lobby");
  await h.getByRole("button", { name: "Start", exact: true }).click();
  await expect(h.getByText("Er is één juist antwoord")).toBeVisible();
  await expect(h.getByText("Niet waar")).toBeVisible();
  await allDutch(h, "question");
  // Dutch words are longer; the row of buttons still has to fit next to each other.
  expect((await h.locator("header").boundingBox())!.height).toBeLessThan(60);
  await allDutch(p, "phone with a question");
  await p.getByRole("button", { name: /Waar$/ }).click();
  await expect(p.getByText("Helemaal juist")).toBeVisible();
  await expect(p.getByText("Je bent 1e van 1")).toBeVisible();
  await allDutch(h, "answer");
  await allDutch(p, "phone with the result");
  await h.getByRole("button", { name: "Tussenstand" }).click();
  await expect(h.getByRole("heading", { name: "Wie drijft bovenaan" })).toBeVisible();
  await allDutch(h, "standings");
  await h.getByRole("button", { name: "Spel stoppen" }).click();
  await h.getByRole("button", { name: "Nu stoppen?" }).click();
  await expect(h.getByText("pakt de kroon")).toBeVisible();
  await h.locator("summary").first().click();
  await allDutch(h, "final screen");
  await expect(p.getByText("Je eindigt als")).toBeVisible();
  await allDutch(p, "phone at the end");
  await h.goto("/library");
  await expect(h.getByText("gewonnen door Lotte")).toBeVisible();
  await h.getByRole("button", { name: /^Meer/ }).first().click();
  await allDutch(h, "library");
});

test("choosing another language counts everywhere, also after a refresh", async ({ room }) => {
  const h = await room.open();
  const other = await room.phone();
  await other.goto("/library");
  await h.goto("/");
  await h.getByLabel("Taal").selectOption("en");
  await expect(h.getByRole("heading", { name: "Who knows?" })).toBeVisible();
  await expect(other.getByRole("heading", { name: "Your quizzes" })).toBeVisible();
  await h.reload();
  await expect(h.getByRole("heading", { name: "Who knows?" })).toBeVisible();
  await expect(h.locator("html")).toHaveAttribute("lang", "en");
});

test("numbers the Belgian way, on the big screen and on a phone", async ({ room }) => {
  const h = await room.open();
  await h.goto("/library");
  await expect(h.getByRole("heading", { name: "Oudejaarsquiz" })).toBeVisible();
  await h.getByRole("button", { name: "Nieuwe quiz" }).click();
  await h.getByLabel("Titel van de quiz").fill("Getallen");
  await h.getByLabel("Vraag", { exact: true }).fill("Hoeveel?");
  await h.getByRole("button", { name: "Schatting" }).click();
  await h.getByLabel("Juiste waarde").fill("1.500,5");
  await expect(h.getByText("Gelezen als")).toHaveCount(0);
  await h.getByLabel("Juiste waarde").fill("1.500");
  await expect(h.getByText("Gelezen als 1500")).toBeVisible();
  await h.getByRole("button", { name: "Nee, 1,5" }).click();
  await expect(h.getByText("Gelezen als")).toHaveCount(0);
  await h.getByLabel("Juiste waarde").fill("1,5 miljoen");
  await expect(h.getByText("Dat is geen getal")).toBeVisible();
  await h.getByLabel("Juiste waarde").fill("1 500");
  // Only having a look at another type loses nothing.
  await h.getByRole("button", { name: "Peiling" }).click();
  await h.getByRole("button", { name: "Schatting" }).click();
  await expect(h.getByLabel("Juiste waarde")).toHaveValue("1500");
  await expect(h.getByText("Bewaard", { exact: true })).toBeVisible();
  await h.getByRole("button", { name: "Speel deze quiz" }).click();
  await h.waitForURL(/\/host\/\d{6}/);
  const p = await room.phone();
  await p.goto(`/play/${h.url().split("/").pop()}`);
  await p.getByLabel("Je naam").fill("Lotte");
  await p.getByRole("button", { name: "Ga zitten" }).click();
  await h.getByRole("button", { name: "Start", exact: true }).click();
  await p.getByLabel("Je schatting").fill("veel");
  await expect(p.getByText("Dat is geen getal")).toBeVisible();
  await expect(p.getByRole("button", { name: "Versturen" })).toBeDisabled();
  // A comma never stands for thousands here.
  await p.getByLabel("Je schatting").fill("1,609");
  await expect(p.getByText("Gelezen als")).toHaveCount(0);
  await p.getByLabel("Je schatting").fill("1499,5");
  await p.getByRole("button", { name: "Onder nul" }).click();
  await expect(p.getByLabel("Je schatting")).toHaveValue("-1499,5");
  await p.getByRole("button", { name: "Onder nul" }).click();
  await accessible(p, "a number on a phone");
  await p.getByRole("button", { name: "Versturen" }).click();
  await expect(h.getByText("Lotte: 1499,5")).toBeVisible();
  await expect(p.getByText("Dicht genoeg")).toBeVisible();
});
