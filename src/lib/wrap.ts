/** Breaks a text into lines, and makes it smaller until it fits. */
export function wrap(text: string, width: number, lines: number, size: number, measure: (text: string, size: number) => number): { size: number; rows: string[] } {
  for (let s = size; ; s -= 4) {
    const rows = [""];
    for (const word of text.split(/\s+/).filter(Boolean)) {
      const longer = `${rows.at(-1)} ${word}`.trim();
      if (rows.at(-1) && measure(longer, s) > width) rows.push(word);
      else rows[rows.length - 1] = longer;
    }
    if (rows.length <= lines && rows.every((row) => measure(row, s) <= width)) return { size: s, rows };
    // Too long all the same: nothing may go missing, so the last line gets the rest.
    if (s <= 24) return { size: s, rows: [...rows.slice(0, lines - 1), rows.slice(lines - 1).join(" ")] };
  }
}
