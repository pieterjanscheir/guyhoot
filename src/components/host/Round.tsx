"use client";
import { MoonTimer } from "@/components/MoonTimer";
import { Token, TOKENS } from "@/components/Token";
import { currentQuestion, isMultiple, normalise } from "@/lib/engine";
import type { Answer, Game, Question } from "@/lib/types";

export function Round({ game }: { game: Game }) {
  const q = currentQuestion(game)!;
  const answers = Object.values(game.answers[q.id] ?? {});
  const total = Object.keys(game.players).length;
  const { phase } = game;

  if (phase === "ready")
    return (
      <main className="grid flex-1 place-items-center py-8 text-center">
        <div className="animate-rise">
          {q.double && <p className="mb-4 inline-block rounded-full bg-amber px-5 py-1.5 text-xl font-bold text-bark">Double acorns</p>}
          <h1 className="mx-auto max-w-5xl text-4xl font-extrabold break-words sm:text-6xl">{q.prompt}</h1>
          <p className="mt-6 text-2xl text-mist">{q.type === "text" ? "Get ready to type" : isMultiple(q) ? "More than one answer is right" : q.type === "poll" ? "Just a poll, vote as you like" : "One answer is right"}</p>
        </div>
      </main>
    );

  return (
    <main className="flex flex-1 flex-col gap-6 py-6">
      <div className="flex items-center gap-6">
        <h1 className="flex-1 text-3xl font-extrabold break-words sm:text-5xl">{q.prompt}</h1>
        {phase === "question" && game.phaseEndsAt !== null && (
          <div className="shrink-0 text-center">
            <MoonTimer startedAt={game.phaseStartedAt} endsAt={game.phaseEndsAt} className="mx-auto size-24 sm:size-32" />
            <p className="mt-2 font-semibold">{answers.length} of {total} in</p>
          </div>
        )}
      </div>
      <div className={`grid flex-1 items-center gap-6 ${q.image ? "lg:grid-cols-2" : ""}`}>
        {q.image && <img src={q.image} alt="" className="mx-auto max-h-[52vh] rounded-3xl object-contain" />}
        {q.type === "text"
          ? <TypedAnswers q={q} answers={answers} reveal={phase === "reveal"} />
          : <Options q={q} answers={answers} reveal={phase === "reveal"} />}
      </div>
      {phase === "reveal" && q.note && <p className="animate-rise rounded-2xl bg-pine px-6 py-4 text-xl"><strong className="text-amber">Did you know?</strong> {q.note}</p>}
    </main>
  );
}

function Options({ q, answers, reveal }: { q: Question; answers: Answer[]; reveal: boolean }) {
  // Five or six options still have to fit on a 720p projector without scrolling.
  const tight = q.options.length > 4;
  return (
    <ul className={tight ? "space-y-2" : "space-y-3"}>
      {q.options.map((option, i) => {
        const votes = answers.filter((a) => a.choices.includes(option.id)).length;
        const right = q.correct.includes(option.id);
        const faded = reveal && q.type !== "poll" && !right;
        return (
          <li key={option.id} className="relative animate-rise overflow-hidden rounded-2xl bg-paper text-bark" style={{ animationDelay: `${i * 70}ms` }}>
            {reveal && (
              <span className="absolute inset-y-0 left-0 opacity-45 transition-[width] duration-700" style={{ width: `${answers.length ? (votes / answers.length) * 100 : 0}%`, background: TOKENS[i]!.color }} />
            )}
            <div className={`relative flex items-center gap-4 px-4 font-bold ${tight ? "min-h-14 py-1 text-xl sm:text-2xl" : "min-h-18 py-2 text-2xl sm:text-3xl"} ${faded ? "opacity-60" : ""}`}>
              <Token index={i} className={tight ? "size-10" : "size-13"} />
              <span className="min-w-0 flex-1 break-words">{option.text}</span>
              {reveal && right && <span className="rounded-full bg-[#2f6b45] px-4 py-1 text-lg text-white">✓ Right</span>}
              {reveal && <span className="tabular-nums" aria-label={`${votes} votes`}>{votes}</span>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function TypedAnswers({ q, answers, reveal }: { q: Question; answers: Answer[]; reveal: boolean }) {
  if (!reveal) return <p className="text-center text-3xl text-mist">Type your answer on your phone</p>;
  const groups = new Map<string, { text: string; count: number }>();
  for (const a of answers.filter((a) => !a.correct)) {
    const key = normalise(a.text) || a.text;
    groups.set(key, { text: groups.get(key)?.text ?? a.text, count: (groups.get(key)?.count ?? 0) + 1 });
  }
  const others = [...groups.values()].sort((a, b) => b.count - a.count).slice(0, 8);
  return (
    <div className="text-center">
      <p className="inline-block animate-pop rounded-3xl bg-good px-10 py-5 text-4xl font-extrabold text-bark sm:text-5xl">{q.accepted[0]}</p>
      <p className="mt-4 text-2xl">{answers.filter((a) => a.correct).length} got it</p>
      {others.length > 0 && (
        <ul className="mt-6 flex flex-wrap justify-center gap-2 text-xl" aria-label="Other answers">
          {others.map((o) => <li key={o.text} className="max-w-full rounded-full bg-moss px-4 py-1.5 break-words">{o.text}{o.count > 1 && ` ×${o.count}`}</li>)}
        </ul>
      )}
    </div>
  );
}
