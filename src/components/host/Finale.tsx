"use client";
import { T, useLanguage, useMessage, useT } from "@/lib/i18n";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Owl } from "@/components/Owl";
import { Token, TOKENS } from "@/components/Token";
import { ErrorText, useAction } from "@/components/ui";
import { createGame, saveQuiz, useEvening, useQuiz } from "@/lib/backend";
import { csv, download } from "@/lib/download";
import { awards, correctLabels, hardQuestions, inWords, isScored, isTyped, normalise, ranking, report, teamRanking } from "@/lib/engine";
import { revengeQuiz, withAccepted } from "@/lib/quiz";
import { useHidden } from "./hidden";
import { Teams } from "./Teams";
import type { Game, Question } from "@/lib/types";

export function Finale({ game }: { game: Game }) {
  const t = useT();
  const router = useRouter();
  const { run, error, busy } = useAction();
  const message = useMessage();
  const language = useLanguage();
  const ranked = ranking(game);
  const questions = report(game);
  const hard = hardQuestions(game);
  const prizes = awards(game);
  const teams = teamRanking(game);
  const winners = teams.length > 0
    ? teams.filter((other) => other.rank === 1).map((winner) => t("Team {name}", { name: t(TOKENS[winner.team]!.name) }))
    : ranked.filter((r) => r.rank === 1).map((r) => r.player.name);

  const mine = useQuiz(game.quiz.id);
  const learned = mine ? withAccepted(mine, game.quiz) : null;

  const revenge = () => run(async () => {
    const quiz = revengeQuiz(game.quiz, hard, { suffix: t("(revenge)"), description: t("The questions most of the room got wrong.") });
    await saveQuiz(quiz);
    router.push(`/edit/${quiz.id}`);
  });

  const save = () => {
    const rows: (string | number)[][] = [
      [t("Rank"), t("Name"), ...(game.teams ? [t("Team")] : []), t("Acorns"), t("Right answers"), t("Best streak"), ...questions.map((r) => r.question.prompt)],
      ...ranked.map(({ player, rank }) => [
        rank, player.name, ...(game.teams ? [t(TOKENS[player.team ?? 0]!.name)] : []), player.score, player.correctCount, player.bestStreak,
        ...questions.map(({ question }) => {
          const a = game.answers[question.id]?.[player.id];
          return a ? inWords(question, a, message) : "";
        }),
      ]),
    ];
    download(`${game.quiz.title} ${t("results")}.csv`, `\ufeff${csv(rows)}`, "text/csv;charset=utf-8");
  };

  return (
    <main className="flex-1 py-6">
      <Leaves />
      <h1 className="text-center text-4xl font-extrabold sm:text-5xl">
        {winners.length === 0
          ? t("Nobody stayed for the end")
          : <>{winners.join(" & ")} <span className="text-amber">{winners.length > 1 ? t("share the roost") : t("rules the roost")}</span></>}
      </h1>
      {teams.length > 0 && (
        <div className="mx-auto mt-8 max-w-4xl">
          <Teams game={game} />
        </div>
      )}
      <Tree ranked={ranked.slice(0, 3)} />
      <WholeEvening pin={game.pin} />

      {prizes.length > 0 && (
        <ul className="mx-auto mt-10 grid max-w-4xl gap-4 sm:grid-cols-3">
          {prizes.map((p) => (
            <li key={p.title} className="card flex items-center gap-3">
              <Owl look={p.player.look} className="size-14 shrink-0" />
              <div className="min-w-0"><p className="font-bold text-amber">{message(p.title)}</p><p className="truncate text-lg font-bold">{p.player.name}</p><p className="text-sm text-mist">{message(p.detail)}</p></div>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button className="btn btn-main" disabled={busy} onClick={() => run(async () => router.push(`/host/${await createGame(game.quiz.id)}`))}>{t("Play again")}</button>
        {hard.length > 0 && <button className="btn" disabled={busy} onClick={revenge}>{hard.length === 1 ? t("Make a quiz of the hardest question") : t("Make a quiz of the {n} hardest", { n: hard.length })}</button>}
        {learned && <button className="btn" disabled={busy} onClick={() => run(() => saveQuiz(learned.quiz, learned.quiz.updatedAt))}>{t("Keep “{answers}” in the quiz", { answers: learned.added.join(", ") })}</button>}
        <button className="btn" onClick={save}>{t("Download results")}</button>
        <Link className="btn" href="/library">{t("Your quizzes")}</Link>
      </div>
      <ErrorText>{error}</ErrorText>

      <div className="mx-auto mt-10 grid max-w-5xl items-start gap-5 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 text-2xl font-bold">{t("Everyone")}</h2>
          <ol className="space-y-1.5">
            {ranked.map(({ player, rank }) => (
              <li key={player.id} className="flex gap-3 text-lg"><span className="w-7 text-right text-mist tabular-nums">{rank}</span><span className="flex flex-1 items-center gap-2 truncate">{player.name}{player.team !== undefined && <Token index={player.team} className="size-6" />}</span><span className="font-bold tabular-nums">{player.score}</span></li>
            ))}
          </ol>
        </section>
        <section className="card">
          <h2 className="mb-3 text-2xl font-bold">{t("Question by question")}</h2>
          <ol className="space-y-3">
            {questions.map(({ question, present, answered, correct, averageMs }) => (
              <li key={question.id}>
                <details>
                  <summary className="cursor-pointer rounded-lg">
                    <span className="font-semibold break-words">{question.prompt}</span>
                <span className="block text-mist">
                  {!isScored(question) ? t(question.type === "poll" ? "{n} votes" : "{n} words", { n: answered }) : t("{n} of {total} right", { n: correct, total: present })}
                  {averageMs !== null && `, ${t("{s} s on average", { s: (averageMs / 1000).toLocaleString(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })}`}
                </span>
                </summary>
                <WhoSaidWhat game={game} question={question} />
                </details>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </main>
  );
}

/** Only once there is something to add up. */
function WholeEvening({ pin }: { pin: string }) {
  const t = useT();
  const night = useEvening(pin);
  if (!night || night.rounds < 2) return null;
  return (
    <section className="card mx-auto mt-10 max-w-3xl" aria-label={t("The whole evening")}>
      <h2 className="text-3xl font-extrabold">{t("The whole evening")}</h2>
      <p className="text-mist">{t("{n} games added up", { n: night.rounds })}</p>
      <ol className="mt-4 max-h-96 space-y-2 overflow-y-auto">
        {night.standings.map((s) => (
          <li key={s.name} className="flex items-center gap-4 text-xl">
            <span className="w-7 text-right text-mist tabular-nums">{s.rank}</span>
            <Owl look={s.look} className="size-11 shrink-0" />
            <span className="min-w-0 flex-1 truncate font-bold">{s.name}</span>
            {s.rounds < night.rounds && <span className="text-base text-mist">{t(s.rounds === 1 ? "{n} game" : "{n} games", { n: s.rounds })}</span>}
            <span className="font-bold tabular-nums">{s.score}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Everyone who gave the same answer together, right answers first. */
function WhoSaidWhat({ game, question }: { game: Game; question: Question }) {
  const message = useMessage();
  const [hidden] = useHidden(game.pin, question.id);
  const groups = new Map<string, { text: string; correct: boolean; names: string[] }>();
  for (const [id, a] of Object.entries(game.answers[question.id] ?? {})) {
    const player = game.players[id];
    if (!player) continue;
    const text = inWords(question, a, message);
    // Two options may read the same, and "Bat" and "bat" are one answer.
    const key = isTyped(question) ? normalise(text) || text : (question.type === "order" ? a.choices : a.choices.toSorted()).join();
    if (isTyped(question) && !a.correct && hidden.has(key)) continue;
    const group = groups.get(key) ?? { text, correct: a.correct === true, names: [] };
    group.names.push(player.name);
    groups.set(key, group);
  }
  const rows = [...groups].sort(([, a], [, b]) => Number(b.correct) - Number(a.correct) || b.names.length - a.names.length);
  const right = correctLabels(question);
  return (
    <div className="mt-2 mb-1 space-y-1.5 border-l-4 border-moss pl-3">
      {right.length > 0 && !rows.some(([, r]) => r.correct) && <p><T text="Nobody had {answer}" answer={<strong>{(question.type === "boolean" ? right.map(message) : right).join(question.type === "order" ? " > " : " / ")}</strong>} /></p>}
      {rows.map(([key, r]) => (
        <p key={key} className="break-words">
          <strong className={r.correct ? "text-good" : ""}>{r.text}{r.correct && " ✓"}</strong> <span className="text-mist">{r.names.join(", ")}</span>
        </p>
      ))}
    </div>
  );
}

/** The best three sit on branches of one tree; higher branch, higher rank. */
function Tree({ ranked }: { ranked: ReturnType<typeof ranking> }) {
  const t = useT();
  const spots = [
    { side: "left-1/2 -translate-x-1/2", top: 0, size: "size-28 sm:size-32", delay: 1.4 },
    { side: "right-[62%]", top: 130, size: "size-22 sm:size-26", delay: 0.8 },
    { side: "left-[62%]", top: 190, size: "size-20 sm:size-22", delay: 0.2 },
  ];
  return (
    <div className="relative mx-auto mt-6 h-[23rem] max-w-2xl">
      <svg viewBox="0 0 600 368" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
        <path d="M282 368Q292 240 290 122h20q-2 126 10 246z" fill="#6b4a30" />
        <path d="M205 118q95 14 190 0" stroke="#6b4a30" strokeWidth="11" strokeLinecap="round" fill="none" />
        <path d="M296 262Q220 232 70 234" stroke="#6b4a30" strokeWidth="10" strokeLinecap="round" fill="none" />
        <path d="M304 304Q390 280 530 278" stroke="#6b4a30" strokeWidth="9" strokeLinecap="round" fill="none" />
      </svg>
      {ranked.map(({ player, rank }, i) => {
        const spot = spots[i]!;
        return (
          <div key={player.id} className={`absolute w-36 text-center ${spot.side}`} style={{ top: spot.top }}>
            <div className="animate-pop" style={{ animationDelay: `${spot.delay}s` }}>
              <Owl look={player.look} className={`mx-auto ${spot.size}`} />
              <p className="mx-auto mt-3 truncate rounded-full bg-paper px-3 py-1 font-bold text-bark">{rank}. {player.name}</p>
              <p className="mt-0.5 font-semibold">{t("{n} acorns", { n: player.score })}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Leaves() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-10 overflow-hidden motion-reduce:hidden">
      {Array.from({ length: 36 }, (_, i) => (
        <span
          key={i} className="absolute top-0 h-5 w-3 animate-fall rounded-[100%_0]"
          style={{
            left: `${(i * 37) % 100}%`, background: TOKENS[i % TOKENS.length]!.color,
            animationDelay: `${1.4 + (i % 12) * 0.22}s`, animationDuration: `${3.4 + (i % 5) * 0.6}s`,
            "--drift": `${((i * 53) % 160) - 80}px`, "--spin": `${360 + ((i * 71) % 500)}deg`,
          } as React.CSSProperties}
        />
      ))}
    </div>
  );
}
