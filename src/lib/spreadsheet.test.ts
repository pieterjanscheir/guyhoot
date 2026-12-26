import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseQuizText } from "./quiz-text";
import { rowsOf } from "./spreadsheet";

const file = (content: BlobPart) => new File([content], "quiz");
const read = async (content: BlobPart) => {
  const { questions, problems } = parseQuizText(await rowsOf(file(content)));
  return { problems, questions: questions.map((q) => [q.prompt, q.seconds, ...q.options.map((o) => (q.correct.includes(o.id) ? `*${o.text}` : o.text))]) };
};
const QUIZ = {
  problems: [],
  questions: [
    ["Wat is 0,1 + 0,2 & nog iets <ja>?", 20, "*0.3", "0.4"],
    ["Welke steden liggen in België?", 30, "*Gent", "Rijsel", "*Luik", "Keulen"],
    ['Wie zei "hallo" op twee regels?', 10, "Ann", "*Bo", "Cas"],
  ],
};

describe("an .xlsx file in the layout of most quiz templates", () => {
  it.each(["openpyxl", "libreoffice"])("reads what %s wrote", async (program) => {
    expect(await read(new Uint8Array(readFileSync(new URL(`fixtures/${program}.xlsx`, import.meta.url))))).toEqual(QUIZ);
  });
  it("says so when it is damaged, or something else", async () => {
    const whole = new Uint8Array(readFileSync(new URL("fixtures/openpyxl.xlsx", import.meta.url)));
    for (const bad of [whole.slice(0, 2000), whole.slice(0, 3), new Uint8Array([0xd0, 0xcf, 0, 0])]) await expect(rowsOf(file(bad))).rejects.toThrow(/could not be read/);
  });
});

describe("a .csv file", () => {
  const rows = (by: string) => ["Question,A,B,Seconds,Right", '"Yes, or ""no""?",yes,no,20,1', "Two?,1;2,3;4,20,2"].map((row) => row.replaceAll(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/g, by)).join("\r\n");
  it("reads commas, and the semicolons of Excel here", async () => {
    expect((await read(rows(","))).questions).toEqual([['Yes, or "no"?', 20, "*yes", "no"], ["Two?", 20, "1;2", "*3;4"]]);
    expect((await read("sep=;\nQuestion;A;B;Seconds;Right\nWat, nu?;ja;nee;20;1\n")).questions).toEqual([["Wat, nu?", 20, "*ja", "nee"]]);
  });
  it("reads letters as an older Excel writes them", async () => {
    expect((await read(new Uint8Array([...'Caf\u00e9?;ja;nee;20;1'].map((c) => c.charCodeAt(0))))).questions).toEqual([["Café?", 20, "*ja", "nee"]]);
  });
});
