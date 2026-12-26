import { readyMadeFor, readyMadeQuizzes } from "./ready-made";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { dutch, dutchMessages } from "./dutch";
import { ordinal, pickLanguage, translate, translateMessage } from "./i18n";

const files = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && !/dutch|\.test\.|_generated/.test(f)).map((f) => readFileSync(join(dir, f), "utf8"));
const app = files("src").join("\n");
const rules = [app, ...files("convex")].join("\n");
const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).toSorted();

it("every translation is used, and keeps the names and numbers of the original", () => {
  for (const [en, nl] of Object.entries(dutch)) {
    expect(app.includes(JSON.stringify(en)), `unused: ${en}`).toBe(true);
    expect(holes(nl), en).toEqual(holes(en));
  }
  for (const [en, nl] of Object.entries(dutchMessages)) expect(holes(nl), en).toEqual(holes(en));
});

it("everything the rules, the server and the paste box say has a translation", () => {
  const found = [
    ...rules.matchAll(/(?:Error|Trouble|\badd|\breturn|\bproblem) ?\(?(?:"([^"\n]+\.)"|`([^`\n]+\.)`)/g),
    ...rules.matchAll(/message: "([^"]+)"/g),
    ...rules.matchAll(/remark\(`([^`]+)`/g),
  ].map((m) => (m[1] ?? m[2])!.replace(/\$\{.*?\}(?=[^}]|$)/g, "7"))
    .filter((m) => /\s/.test(m) && m !== "Invalid owner.");
  expect(found.length).toBeGreaterThan(60);
  expect(found.filter((m) => translateMessage("nl", m) === m)).toEqual([]);
});

it("translates a message inside a message, and leaves someone's own words alone", () => {
  expect(translateMessage("nl", "Question 3: mark a right answer.")).toBe("Vraag 3: duid een juist antwoord aan.");
  expect(translateMessage("nl", 'Question 1 (Wie?): cannot read "Antwoord: Brussel".')).toBe('Vraag 1 (Wie?): bevat iets onleesbaars: "Antwoord: Brussel".');
  expect(translateMessage("nl", 'Question 2 (Why (me): now?): "3.5 $& m" is read as 3.5 $& m.')).toBe('Vraag 2 (Why (me): now?): "3.5 $& m" wordt gelezen als 3.5 $& m.');
});

it("fills in values, in either language", () => {
  expect(translate("en", "Question {n} of {total}", { n: 2, total: 9 })).toBe("Question 2 of 9");
  expect(translate("nl", "Question {n} of {total}", { n: 2, total: 9 })).toBe("Vraag 2 van 9");
  // A name is never read as part of the sentence.
  expect(translate("nl", "Carry on as {name}", { name: "{name} $&" })).toBe("Verder als {name} $&");
  expect(translate("en", "Carry on as {name}", { name: "سلام!" })).toBe("Carry on as \u2068سلام!\u2069");
  expect(translateMessage("nl", "1.5 s per right answer")).toBe("1,5 s per juist antwoord");
  expect(translateMessage("en", "1.5 s per right answer")).toBe("1.5 s per right answer");
  expect(translateMessage("nl", "Something new")).toBe("Something new");
});

it("counts places", () => {
  expect([1, 2, 3, 4, 11, 12, 13, 21, 111].map((n) => ordinal(n, "en"))).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "111th"]);
  expect(ordinal(1, "nl")).toBe("1e");
});

it("follows the browser until someone chooses", () => {
  expect(pickLanguage(null, ["nl-BE", "en"])).toBe("nl");
  expect(pickLanguage(null, ["fr-BE", "nl"])).toBe("nl");
  expect(pickLanguage(null, ["fr"])).toBe("en");
  expect(pickLanguage("en", ["nl"])).toBe("en");
  expect(pickLanguage("xx", [])).toBe("en");
});

it("offers ready-made quizzes in the reader's language first, and all of them", () => {
  const ids = (language: "en" | "nl") => readyMadeFor(language).map((q) => q.id);
  expect(ids("nl").slice(0, 2)).toEqual(["ready-otters-nl", "ready-oudejaar"]);
  expect(ids("en").slice(-2)).toEqual(["ready-oudejaar", "ready-belgie"]);
  expect(ids("nl").toSorted()).toEqual(readyMadeQuizzes.map((q) => q.id).toSorted());
});
