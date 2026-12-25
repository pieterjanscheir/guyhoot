"use client";
import { useAnswerText, useT } from "@/lib/i18n";
import { useState } from "react";
import { amount } from "@/lib/engine";
import { parseAmount } from "@/lib/number";

/**
 * A number the way people here write one: 42,5 and 1.500 too. A number field of
 * the browser reads those as 425 and 1.5, or drops them without a word.
 */
export function NumberInput({ label, placeholder, initial, onChange, big = false }: {
  label: string;
  placeholder: string;
  initial?: number;
  /** Gets undefined while it is no number. */
  onChange: (value: number | undefined) => void;
  /** The one thing on the screen. */
  big?: boolean;
}) {
  const t = useT();
  const say = useAnswerText("estimate");
  const [text, setText] = useState(initial === undefined ? "" : say(String(initial)));
  const read = parseAmount(text.trim());
  const type = (next: string) => {
    setText(next);
    onChange(parseAmount(next.trim())?.target);
  };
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
      {text.trim() !== "" && text !== "-" && (!read || read.unsure) && (
        <p className="mt-1 text-base font-semibold text-gold" role="status">{read ? t("Read as {n}", { n: say(amount(read.target)) }) : t("That is not a number")}</p>
      )}
    </div>
  );
}
