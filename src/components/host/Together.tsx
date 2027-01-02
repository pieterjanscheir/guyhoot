import { useT, type Text } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { Stars } from "@/components/Stars";
import { STARS, type together } from "@/lib/engine";

const CHEERS: Text[] = ["The water was deep this time", "Well swum, all together", "What a strong team of otters", "Nothing gets past you lot"];

/** What everyone got right together, as water that rises to the next star. */
export function Together({ score, over = false }: { score: ReturnType<typeof together>; over?: boolean }) {
  const t = useT();
  const share = score.asked ? score.right / score.asked : 0;
  const [level, setLevel] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setLevel(share), 300);
    return () => clearTimeout(timer);
  }, [share]);
  if (score.asked === 0)
    return (
      <section className="mx-auto w-full max-w-4xl text-center">
        <h1 className="text-4xl font-extrabold sm:text-6xl">{over ? t("That was it") : t("All together")}</h1>
        {!over && <p className="mt-5 text-2xl text-mist">{t("Nothing to count yet.")}</p>}
      </section>
    );
  return (
    <section className="mx-auto w-full max-w-4xl text-center" aria-label={t("All together")}>
      <h1 className="text-4xl font-extrabold sm:text-6xl">{over ? t(CHEERS[score.stars]!) : t("All together")}</h1>
      <Stars n={score.stars} className="mt-6 text-6xl sm:text-7xl" />
      <div className="relative mt-8 h-16 overflow-hidden rounded-full bg-pine">
        <span className="absolute inset-y-0 left-0 rounded-full bg-wave transition-[width] duration-1000" style={{ width: `${level * 100}%` }} />
        {STARS.map((from) => <span key={from} className="absolute inset-y-0 w-1 bg-paper" style={{ left: `${from * 100}%` }} />)}
      </div>
      <div className="relative h-8 text-xs sm:text-xl" aria-hidden>
        {STARS.map((from, i) => <span key={from} className="absolute mt-1 -translate-x-1/2" style={{ left: `${from * 100}%` }}>{"⭐".repeat(i + 1)}</span>)}
      </div>
      <p className="mt-5 text-3xl font-bold">{t("{right} of {asked} right", score)}</p>
    </section>
  );
}
