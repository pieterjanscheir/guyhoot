import { TOKENS } from "@/components/Token";
import type { PlayerView } from "@/lib/types";

export function Centre({ children }: { children: React.ReactNode }) {
  return <div className="my-auto animate-rise text-center">{children}</div>;
}

export function TeamLine({ view }: { view: PlayerView }) {
  const mine = view.teams.find((t) => t.team === view.me.team);
  if (!mine) return null;
  return <p className="mt-2 text-lg">Team {TOKENS[mine.team]!.name} is <strong>{ordinal(mine.rank)}</strong> of {view.teams.length} with {mine.score}</p>;
}

/** `solo` leaves out everything about other players. */
export function Result({ view, result, solo = false }: { view: PlayerView; result: NonNullable<PlayerView["result"]>; solo?: boolean }) {
  const poll = result.correct === null;
  const type = view.question?.type;
  return (
    <Centre>
      <div className="mx-auto grid size-24 animate-pop place-items-center rounded-full text-5xl font-extrabold text-bark" style={{ background: poll ? "var(--color-mist)" : result.correct ? "var(--color-good)" : "var(--color-bad)" }} aria-hidden>
        {poll ? "~" : result.correct ? "✓" : "✕"}
      </div>
      <h1 id="result" className="mt-5 text-4xl font-extrabold">{poll ? (type === "cloud" ? "Thanks for your word" : "Thanks for voting") : result.correct && type === "estimate" ? "Close enough" : result.correct ? "Spot on" : view.myAnswer ? "Not this time" : "Time flew by"}</h1>
      {!poll && !solo && <p className="mt-2 text-2xl font-bold text-amber">{result.points > 0 ? "+" : ""}{result.points} acorns</p>}
      {!poll && (!result.correct || type === "estimate") && result.answers.length > 0 && <p className="mt-4 text-lg break-words">{type === "order" ? "Right order" : "Right answer"}: <strong>{result.answers.join(type === "order" ? " → " : ", ")}</strong></p>}
      {result.note && <p className="mx-auto mt-4 max-w-sm text-mist">{result.note}</p>}
      {!solo && <p className="mt-6 text-lg">You are <strong>{ordinal(view.me.rank)}</strong> of {view.playerCount}</p>}
      {!solo && view.ahead && <p className="mt-1 text-mist">{view.ahead.gap} acorns behind {view.ahead.name}</p>}
      <TeamLine view={view} />
    </Centre>
  );
}

export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
}
