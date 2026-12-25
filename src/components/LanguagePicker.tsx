"use client";
import { chooseLanguage, useLanguage, useT, type Language } from "@/lib/i18n";

export function LanguagePicker() {
  const t = useT();
  return (
    <label className="mx-auto flex items-center gap-2 text-mist">
      {t("Language")}
      <select className="btn btn-quiet" value={useLanguage()} onChange={(e) => chooseLanguage(e.target.value as Language)}>
        <option value="en" lang="en">English</option>
        <option value="nl" lang="nl">Nederlands</option>
      </select>
    </label>
  );
}
