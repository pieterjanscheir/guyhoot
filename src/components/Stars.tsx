import { useT } from "@/lib/i18n";
import { STARS } from "@/lib/engine";

export function Stars({ n, className = "" }: { n: number; className?: string }) {
  const t = useT();
  return (
    <p className={className} role="img" aria-label={t("{n} of 3 stars", { n })}>
      {STARS.map((from, i) => <span key={from} className={i < n ? "inline-block animate-pop" : "opacity-25 grayscale"}>⭐</span>)}
    </p>
  );
}
