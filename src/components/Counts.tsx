import { useT } from "@/lib/i18n";
import { ConfirmButton } from "./ui";

/** Takes a question that turns out to be wrong out of the game, and back in. */
export function Counts({ off, disabled, onChange }: { off: boolean; disabled: boolean; onChange: (counts: boolean) => void }) {
  const t = useT();
  return off
    ? <button className="btn" disabled={disabled} onClick={() => onChange(true)}>{t("Count it after all")}</button>
    : <ConfirmButton className="btn-quiet" disabled={disabled} confirm={t("Take it out?")} onConfirm={() => onChange(false)}>{t("Does not count")}</ConfirmButton>;
}
