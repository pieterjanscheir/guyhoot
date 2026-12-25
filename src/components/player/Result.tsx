import { ordinal, T, useLanguage, useMessage, useT } from "@/lib/i18n";
import { TOKENS } from "@/components/Token";
import type { PlayerView } from "@/lib/types";

export function Centre({ children }: { children: React.ReactNode }) {
  return <div className="my-auto animate-rise text-center">{children}</div>;
}

export function TeamLine({ view }: { view: PlayerView }) {
  const t = useT();
  const language = useLanguage();
  const mine = view.teams.find((other) => other.team === view.me.team);
  if (!mine) return null;
  return <p className="mt-2 text-lg"><T text="Team {name} is {place} of {total} with {score}" name={t(TOKENS[mine.team]!.name)} place={<strong>{ordinal(mine.rank, language)}</strong>} total={view.teams.length} score={mine.score} /></p>;
}

/** `solo` leaves out everything about other players. */
export function Result({ view, result, solo = false }: { view: PlayerView; result: NonNullable<PlayerView["result"]>; solo?: boolean }) {
  const t = useT();
  const language = useLanguage();
  const message = useMessage();
  const poll = result.correct === null;
  const type = view.question?.type;
  return (
    <Centre>
      <div className="mx-auto grid size-24 animate-pop place-items-center rounded-full text-5xl font-extrabold text-bark" style={{ background: poll ? "var(--color-mist)" : result.correct ? "var(--color-good)" : "var(--color-bad)" }} aria-hidden>
        {poll ? "~" : result.correct ? "✓" : "✕"}
      </div>
      <h1 id="result" className="mt-5 text-4xl font-extrabold">{poll ? (type === "cloud" ? t("Thanks for your word") : t("Thanks for voting")) : result.correct && type === "estimate" ? t("Close enough") : result.correct ? t("Spot on") : view.myAnswer ? t("Not this time") : t("Time flew by")}</h1>
      {!poll && !solo && <p className="mt-2 text-2xl font-bold text-amber">{result.points > 0 ? "+" : ""}{t("{n} acorns", { n: result.points })}</p>}
      {!poll && (!result.correct || type === "estimate") && result.answers.length > 0 && <p className="mt-4 text-lg break-words">{type === "order" ? t("Right order") : t("Right answer")}: <strong>{(type === "boolean" ? result.answers.map(message) : result.answers).join(type === "order" ? " → " : ", ")}</strong></p>}
      {!poll && !result.correct && result.pictures.length > 0 && <div className="mt-3 flex flex-wrap justify-center gap-3">{result.pictures.map((src) => <img key={src} src={src} alt="" className="max-h-32 max-w-[45%] rounded-xl object-contain" />)}</div>}
      {result.note && <p className="mx-auto mt-4 max-w-sm text-mist">{result.note}</p>}
      {!solo && <p className="mt-6 text-lg"><T text="You are {place} of {total}" place={<strong>{ordinal(view.me.rank, language)}</strong>} total={view.playerCount} /></p>}
      {!solo && view.ahead && <p className="mt-1 text-mist">{t("{gap} acorns behind {name}", view.ahead)}</p>}
      <TeamLine view={view} />
    </Centre>
  );
}
