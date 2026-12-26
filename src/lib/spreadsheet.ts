/** Reads a spreadsheet file into rows with tabs, as if someone copied its cells. */

/** Far more than a hundred questions, and little enough for a phone. */
const MOST = 20_000_000;
/** Further than this no quiz goes, and a damaged address would fill the memory. */
const FAR = 1000;
const NOT_READ = "That file could not be read. Save it as .xlsx or .csv, or copy its rows.";

export async function rowsOf(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  // Every zip starts like this, and an .xlsx is one.
  const zipped = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const rows = zipped ? await workbook(bytes).catch(() => null) : bytes.includes(0) ? null : separated(decode(bytes));
  if (!rows) throw new Error(NOT_READ);
  return rows.map((row) => row.map(cell).join("\t")).join("\n").replace(/\n+$/, "");
}

const cell = (text: string) => (/["\t\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);

/** Excel in this country does not write UTF-8 unless it is asked to. */
function decode(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

function separated(text: string): string[][] {
  const clean = text.replace(/\r\n?/g, "\n").replace(/^sep=.\n/, "");
  const outside = clean.replace(/"(?:[^"]|"")*"/g, "");
  const often = (sign: string) => outside.split(sign).length;
  const by = ["\t", ";", ","].reduce((best, sign) => (often(sign) > often(best) ? sign : best));
  const rows: string[][] = [[]];
  for (const [, quoted, plain, end] of clean.matchAll(new RegExp(`(?:"((?:[^"]|"")*)"(?=[${by}\\n]|$)|([^${by}\\n]*))([${by}\\n]|$)`, "g"))) {
    rows.at(-1)!.push(quoted?.replaceAll('""', '"') ?? plain!);
    if (end === "\n") rows.push([]);
  }
  return rows;
}

/* ---------- .xlsx: a zip with xml in it ---------- */

async function workbook(bytes: Uint8Array): Promise<string[][] | null> {
  const files = directory(bytes);
  const text = async (name: string) => (files.has(name) ? decode(await inflate(bytes, files.get(name)!)) : "");
  const shared = inside(await text("xl/sharedStrings.xml"), "si").map(written);
  const number = (name: string) => Number(/\d+/.exec(name)?.[0]);
  const sheets = [...files.keys()].filter((name) => /^xl\/worksheets\/[^/]+\.xml$/.test(name)).sort((a, b) => number(a) - number(b));
  // The first one with something in it: some start with an empty one.
  for (const name of sheets) {
    const rows = sheet(await text(name), shared);
    if (rows.some((row) => row.some(Boolean))) return rows;
  }
  return null;
}

type Entry = { at: number; size: number; packed: boolean };

/** What is in the zip, from the list at its end. */
function directory(bytes: Uint8Array): Map<string, Entry> {
  const view = new DataView(bytes.buffer);
  let end = bytes.length - 22;
  while (view.getUint32(end, true) !== 0x06054b50) end--;
  const found = new Map<string, Entry>();
  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left--) {
    const [name, extra, comment] = [28, 30, 32].map((offset) => view.getUint16(at + offset, true)) as [number, number, number];
    found.set(decode(bytes.subarray(at + 46, at + 46 + name)), {
      at: view.getUint32(at + 42, true), size: view.getUint32(at + 20, true), packed: view.getUint16(at + 10, true) !== 0,
    });
    at += 46 + name + extra + comment;
  }
  return found;
}

async function inflate(bytes: Uint8Array, { at, size, packed }: Entry): Promise<Uint8Array> {
  const view = new DataView(bytes.buffer);
  const start = at + 30 + view.getUint16(at + 26, true) + view.getUint16(at + 28, true);
  const data = bytes.slice(start, start + size);
  if (!packed) return data;
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MOST) throw new Error("Too large");
    parts.push(value as Uint8Array<ArrayBuffer>);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

/** Some programs put a prefix before every name. Gives the attributes and what is inside. */
const tag = (name: string) => new RegExp(`<(?:\\w+:)?${name}((?:\\s[^>]*?)?)(?:/>|>(.*?)</(?:\\w+:)?${name}>)`, "gs");
const inside = (xml: string, name: string) => [...xml.matchAll(tag(name))].map(([, , inner]) => inner ?? "");

const SIGNS: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const plain = (xml: string) =>
  xml
    .replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex?: string, decimal?: string, name?: string) =>
      name ? (SIGNS[name] ?? all) : String.fromCodePoint(hex ? Number.parseInt(hex, 16) : Number(decimal)))
    // How Excel writes a line break from another system.
    .replace(/_x000D_\n?/g, "\n");

/** A text in pieces, one for each style. How to pronounce it is another thing. */
const written = (xml: string) => inside(xml.replace(tag("rPh"), ""), "t").map(plain).join("");

function sheet(xml: string, shared: string[]): string[][] {
  const rows: string[][] = [];
  for (const [, place, row = ""] of xml.matchAll(tag("row"))) {
    // Empty rows are left out of the file. With them, "Row 9" is row 9 in Excel too.
    const number = Math.min(FAR, Number(/\sr="(\d+)"/.exec(place!)?.[1]));
    while (rows.length < number - 1) rows.push([]);
    const cells: string[] = [];
    for (const [, attributes, inner = ""] of row.matchAll(tag("c"))) {
      const letters = /\sr="([A-Z]+)/.exec(attributes!)?.[1];
      const column = letters ? [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0) - 1 : cells.length;
      const type = /\st="(\w+)"/.exec(attributes!)?.[1];
      const value = inside(inner, "v")[0] ?? "";
      if (column >= FAR) continue;
      while (cells.length < column) cells.push("");
      cells[column] = type === "s" ? (shared[Number(value)] ?? "")
        : type === "inlineStr" ? written(inner)
        : type || value === "" ? plain(value)
        // 0.1 + 0.2 is kept as 0.30000000000000004, and shown as 0.3.
        : String(Number(Number(value).toPrecision(15)));
    }
    rows.push(cells);
  }
  return rows;
}
