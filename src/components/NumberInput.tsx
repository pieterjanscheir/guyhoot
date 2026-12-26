"use client";
import { useAnswerText, useLanguage, useT } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import { amount } from "@/lib/engine";
import { readNumber } from "@/lib/number";

/**
 * A number the way people here write one: 42,5 and 1.500 too. A number field of
 * the browser reads those as 425 and 1.5, or drops them without a word.
 */
export function NumberInput({ label, placeholder, unit, initial, onChange, big = false }: {
  label: string;
  placeholder: string;
  /** May be typed too. Any other word, like "million", makes it no number. */
  unit?: string;
  initial?: number;
  /** Gets undefined while it is no number. */
  onChange: (value: number | undefined) => void;
  /** The one thing on the screen. */
  big?: boolean;
}) {
  const t = useT();
  const language = useLanguage();
  const say = useAnswerText("estimate");
  const [text, setText] = useState(initial === undefined ? "" : say(String(initial)));
  /** 1.609 means what it says, and not 1609. */
  const [exact, setExact] = useState(true);
  const read = readNumber(text, unit, language);
  const type = (next: string) => {
    setText(next);
    setExact(false);
    onChange(readNumber(next, unit, language)?.value);
  };
  // Another unit may turn "102 m" into a number, or into none. What was a number stays that number.
  const before = useRef(unit);
  useEffect(() => {
    const old = readNumber(text, before.current, language);
    before.current = unit;
    if (exact || readNumber(text, unit, language)?.value === old?.value) return;
    if (old) setText(say(String(old.value)));
    else onChange(readNumber(text, unit, language)?.value);
  }, [unit, text, exact, language, say, onChange]);
  return (
    <div className="min-w-0 flex-1">
      <div className="flex gap-2">
        <input
          className={`field ${big ? "text-3xl font-extrabold" : ""}`} inputMode="decimal" autoComplete="off" maxLength={30} autoFocus={big}
          aria-label={label} placeholder={placeholder} value={text} onChange={(e) => type(e.target.value)}
        />
        {/* The number keys of a phone have no minus. */}
        <button type="button" className="btn btn-quiet px-3" aria-label={t("Below zero")} aria-pressed={text.startsWith("-")} onClick={() => type(text.startsWith("-") ? text.slice(1) : `-${text}`)}>±</button>
      </div>
      {!exact && text.trim() !== "" && text !== "-" && (!read || read.other !== undefined) && (
        <p className="mt-1 text-base font-semibold text-gold" role="status">
          {read ? t("Read as {n}", { n: say(amount(read.value)) }) : t("That is not a number")}
          {read?.other !== undefined && <button type="button" className="ml-3 min-h-11 underline underline-offset-4" onClick={() => { setExact(true); onChange(read.other); }}>{t("No, {n}", { n: say(String(read.other)) })}</button>}
        </p>
      )}
    </div>
  );
}
