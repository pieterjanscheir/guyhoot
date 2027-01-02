import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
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

/** A zip as some program might write it: with a comment, extra fields, and files that are not packed. */
function zip(files: Record<string, string>, { packed = true, extra = "extra" } = {}) {
  const local: Buffer[] = [];
  const list: Buffer[] = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = packed ? deflateRawSync(text) : Buffer.from(text);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50);
    head.writeUInt16LE(name.length, 26);
    head.writeUInt16LE(extra.length, 28);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50);
    entry.writeUInt16LE(packed ? 8 : 0, 10);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt16LE(extra.length, 30);
    entry.writeUInt16LE(7, 32);
    entry.writeUInt32LE(at, 42);
    const part = Buffer.concat([head, Buffer.from(name + extra), data]);
    local.push(part);
    list.push(Buffer.concat([entry, Buffer.from(`${name + extra}comment`)]));
    at += part.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(list.length, 10);
  end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...local, ...list, end, Buffer.from("a comment at the end")]));
}

describe("an .xlsx file with things a tidy one does not have", () => {
  const sheet = (rows: string) => ({ "xl/worksheets/sheet1.xml": `<worksheet><sheetData>${rows}</sheetData></worksheet>` });
  const rows = async (files: Record<string, string>, how?: Parameters<typeof zip>[1]) => (await rowsOf(file(zip(files, how)))).split("\n");

  it.each([true, false])("finds the files in the zip, packed: %s", async (packed) => {
    expect(await rows(sheet('<row r="1"><c r="A1"><v>7</v></c></row>'), { packed })).toEqual(["7"]);
  });
  it("puts every cell in its own column and row, also far to the right", async () => {
    expect(await rows(sheet('<row r="3" spans="1:30"><c r="B3"><v>1</v></c><c r="D3" s="4"/><c r="AB3"><v>2</v></c></row>')))
      .toEqual(["", "", `\t1${"\t".repeat(26)}2`]);
    expect(await rows(sheet("<row><c><v>1</v></c><c><v>2</v></c></row>"))).toEqual(["1\t2"]);
  });
  it("is not kept busy by a damaged address", async () => {
    expect(await rows(sheet('<row r="1"><c r="A1"><v>1</v></c><c r="ZZZZZZZ1"><v>2</v></c></row>'))).toEqual(["1"]);
    expect(await rows(sheet('<row r="99999999999"><c r="A1"><v>1</v></c></row>'))).toHaveLength(1000);
  });
  it("reads texts in pieces, with signs, breaks and how to pronounce them", async () => {
    const text = "<x:si><x:r><x:t>A &amp;lt; </x:t></x:r><x:r><x:rPr/><x:t xml:space=\"preserve\">&#x1F9A6;&#233;&apos;&unknown;</x:t></x:r><x:rPh><x:t>no</x:t></x:rPh></x:si><x:si/><x:si><x:t>one_x000D_\ntwo_x000D_three</x:t></x:si>";
    expect(await rowsOf(file(zip({
      "xl/sharedStrings.xml": `<x:sst>${text}</x:sst>`,
      ...sheet('<x:row r="1"><x:c r="A1" t="s"><x:v>0</x:v></x:c><x:c r="B1" t="s"><x:v>1</x:v></x:c><x:c r="C1" t="s"><x:v>2</x:v></x:c><x:c r="D1" t="s"><x:v>9</x:v></x:c></x:row>'),
    })))).toBe("A &lt; 🦦é'&unknown;\t\t\"one\ntwo\nthree\"\t");
  });
  it("reads numbers, formulas and texts inside the cell", async () => {
    expect(await rows(sheet('<row r="1"><c r="A1"><v>0.30000000000000004</v></c><c r="B1"><v>1.9E3</v></c><c r="C1" t="str"><f>A1</f><v>1.90</v></c><c r="D1" t="inlineStr"><is><t>in</t></is></c><c r="E1"><f>A9</f></c><c r="F1"><v>0</v></c></row>')))
      .toEqual(["0.3\t1900\t1.90\tin\t\t0"]);
  });
  it("takes the first sheet with something in it, in their order", async () => {
    const one = (n: string) => `<row r="1"><c r="A1"><v>${n}</v></c></row>`;
    expect(await rows({ "xl/worksheets/sheet10.xml": one("10"), "xl/worksheets/_rels/sheet1.xml.rels": one("9"), "xl/worksheets/sheet2.xml": one("2"), "xl/worksheets/sheet1.xml": '<row r="1"><c r="A1" s="1"/></row>' })).toEqual(["2"]);
    await expect(rows(sheet(""))).rejects.toThrow(/could not be read/);
  });
  it("stops at a file that unpacks to far too much", async () => {
    await expect(rows(sheet(" ".repeat(20_000_001)))).rejects.toThrow(/could not be read/);
  });
  it("names the row as Excel does", async () => {
    const whole = new Uint8Array(readFileSync(new URL("fixtures/openpyxl.xlsx", import.meta.url)));
    expect((await rowsOf(file(whole))).split("\n")[8]).toMatch(/^1\tWat is/);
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

describe("cells that show something else than the file keeps", () => {
  const show = async (code: string, value: string, { id = 164, late = false } = {}) => (await rowsOf(file(zip({
    "xl/workbook.xml": `<workbook><workbookPr${late ? ' date1904="1"' : ""}/></workbook>`,
    "xl/styles.xml": `<styleSheet><numFmts><numFmt numFmtId="164" formatCode="${code}"/></numFmts><cellStyleXfs><xf numFmtId="14"/></cellStyleXfs><cellXfs><xf numFmtId="0"/><xf numFmtId="${id}" fontId="0"><alignment/></xf></cellXfs></styleSheet>`,
    "xl/worksheets/sheet1.xml": `<sheetData><row r="1"><c r="A1" s="1"><v>${value}</v></c><c r="B1" s="0" t="n"><v>7</v></c><c r="C1" t="b"><v>1</v></c><c r="D1" t="b"><v>0</v></c></row></sheetData>`,
  })))).split("\t");
  it("reads true and false", async () => expect(await show("0", "5")).toEqual(["5", "7", "True", "False"]));
  it.each([
    ["dd/mm/yyyy", "45292", "01/01/2024"], ["[Red]0", "45292", "45292"], ["0&quot; dagen&quot;", "3", "3"], ["General", "1830", "1830"],
    ["yyyy", "11160", "1930"], ["d mmm yyyy h:mm", "45292.5", "01/01/2024"], ["h:mm", "0.75", "18:00"], ["0.0%", "0.07", "7%"], ["dd/mm/yyyy", "1e300", "1e+300"],
  ])("shows %s of %s as %s", async (code, value, text) => expect((await show(code, value))[0]).toBe(text));
  it.each([[14, "45292", "01/01/2024"], [22, "45292.5", "01/01/2024"], [20, "0.5", "12:00"], [46, "0.5", "12:00"], [9, "0.5", "50%"], [2, "0.5", "0.5"]])("knows its own style %i", async (id, value, text) => expect((await show("x", value, { id }))[0]).toBe(text));
  it("counts from 1904 where an old Mac did", async () => expect((await show("d/m/yy", "43830", { late: true }))[0]).toBe("01/01/2024"));
});

describe("commas that are part of the answers", () => {
  it("leaves a text with questions as it is", async () => {
    const text = "Which list is right?\n* red, white, blue, green\n- red, white, blue, black";
    expect(await rowsOf(new File([text], "quiz.TXT"))).toBe(text);
    expect(await rowsOf(new File(["a\tb, c\td"], "quiz.txt"))).toBe("a\tb, c\td");
  });
  it("splits on the semicolon that makes equal rows", async () => {
    expect(await read("Welke steden?;Gent, Brugge, Aalst, Ronse;Luik, Namen, Hoei, Dinant;20;1\nEn welke, zeg eens?;Gent, Brugge;Luik;20;2\n")).toEqual({
      problems: [], questions: [["Welke steden?", 20, "*Gent, Brugge, Aalst, Ronse", "Luik, Namen, Hoei, Dinant"], ["En welke, zeg eens?", 20, "Gent, Brugge", "*Luik"]],
    });
  });
});
