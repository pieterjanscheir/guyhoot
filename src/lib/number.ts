const NUMBER = new RegExp(
  "^([-+]?)" +
    // Thousands in groups of three with one kind of mark, or plain digits.
    "(?:([1-9]\\d{0,2}(?:([ \\u00a0\\u202f'.,])\\d{3})(?:\\3\\d{3})*)|(\\d+))" +
    "(?:[.,](\\d+))?" +
    // A unit never looks like more number, so ranges, dates and "1e6" are refused.
    "(?:\\s*((?![eE][-+]?\\d)[\\p{L}%\u2030\u00b0\u20ac$\u00a3\u00b5].*))?$",
  "u",
);

/** "12 500,5 km" and "12,500.5 km" both read as 12500.5. Who writes Dutch never puts a comma after the thousands. */
export function parseAmount(text: string, language: "en" | "nl" = "en"): { target: number; unit?: string; unsure: boolean } | undefined {
  const [match, sign, grouped, mark, plain, decimals, unit] = NUMBER.exec(text) ?? [];
  if (match === undefined || /\s\d/.test(unit ?? "")) return;
  if (language === "nl" && !decimals && /^[-+]?\d{1,3},\d{3}(?!\d|,)/.test(text)) return { target: Number(text.replace(",", ".").match(/^[-+]?[\d.]+/)![0]), unit: unit?.trim().slice(0, 20) || undefined, unsure: false };
  const whole = plain ?? grouped!.replace(/\D/g, "");
  return {
    target: Number(`${sign}${whole}${decimals ? `.${decimals}` : ""}`),
    unit: unit?.trim().slice(0, 20) || undefined,
    // "8.849" is 8849 in Belgium and 8.849 in English. Thousands are likelier in a quiz, but say so.
    unsure: !decimals && (mark === "." || mark === ",") && whole.length <= 6,
  };
}

/**
 * A number on its own, or with the unit that was asked for. `other` is what it
 * could mean as well: 1.609 is more than a thousand, or a mile in kilometres.
 */
export function readNumber(text: string, unit = "", language: "en" | "nl" = "en"): { value: number; other?: number } | undefined {
  const read = parseAmount(text.trim(), language);
  if (!read || (read.unit && read.unit.toLowerCase() !== unit.trim().toLowerCase())) return;
  return { value: read.target, other: read.unsure ? Number.parseFloat(text.trim().replace(",", ".")) : undefined };
}
