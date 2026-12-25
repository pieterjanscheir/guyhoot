import { useT } from "@/lib/i18n";

/** Answers the host counted as right after all, each with a way back. */
export function Accepted({ answers, disabled, onUndo }: {
  answers: { key: string; text: string; count: number }[];
  disabled: boolean;
  onUndo: (text: string) => void;
}) {
  const t = useT();
  if (answers.length === 0) return null;
  return (
    <ul className="mt-4 flex flex-wrap justify-center gap-2 text-xl" aria-label={t("Also right")}>
      {answers.map((o) => (
        <li key={o.key} className="flex max-w-full items-center rounded-full bg-good text-bark">
          <span className="min-w-0 py-1.5 pl-4 font-semibold break-words">✓ {o.text}{o.count > 1 && ` ×${o.count}`}</span>
          <button className="min-h-11 rounded-full px-4 font-bold hover:underline" disabled={disabled} aria-label={t("Do not count “{answer}” after all", { answer: o.text })} onClick={() => onUndo(o.text)}>↶</button>
        </li>
      ))}
    </ul>
  );
}
