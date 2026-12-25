import type { Language } from "./i18n";

export function download(name: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name.replace(/[\\/:*?"<>|]+/g, "-");
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** In Dutch as a spreadsheet there expects it: a comma in a number, so something else between the cells. */
export function csv(rows: (string | number)[][], language: Language): string {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          // Player names are untrusted; keep spreadsheets from running them.
          const safe =
            typeof cell === "string" ? (/^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell) : language === "nl" ? String(cell).replace(".", ",") : String(cell);
          return `"${safe.replaceAll('"', '""')}"`;
        })
        .join(language === "nl" ? ";" : ","),
    )
    .join("\r\n");
}

/** Smaller than this, a picture is a stamp on the big screen, and has no room to tap a spot. */
const SMALL = 480;

/** Makes a picture fit for storage and for the screen: JPEG, and the longest side at most this. */
export async function compressImage(file: File, longest = 900): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("That file is not an image this browser can read.");
  });
  const side = Math.max(bitmap.width, bitmap.height);
  const scale = Math.min(longest, Math.max(side, SMALL)) / side;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fbf2de";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.75);
}
