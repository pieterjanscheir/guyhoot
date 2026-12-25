import { useT } from "@/lib/i18n";
import { chooseTheme, useTheme } from "./use-theme";

/** A projector asks for something else than a dark living room. */
export function ThemeButton({ small = false }: { small?: boolean }) {
  const t = useT();
  const theme = useTheme();
  if (!theme) return null;
  const label = theme === "dark" ? t("Light colours") : t("Dark colours");
  const mark = theme === "dark" ? "☀️" : "🌙";
  return (
    <button type="button" className="btn btn-quiet" title={small ? label : undefined} aria-label={label} onClick={() => chooseTheme(theme === "dark" ? "light" : "dark")}>
      <span aria-hidden>{mark}</span>{!small && label}
    </button>
  );
}
