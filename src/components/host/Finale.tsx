"use client";
import { useEffect, useState } from "react";
import { useAnswerText, T, useLanguage, useMessage, useT } from "@/lib/i18n";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { namesOf } from "@/components/RecentGames";
import { Otter } from "@/components/Otter";
import { SharePicture } from "@/components/SharePicture";
import { Token, TOKENS } from "@/components/Token";
import { ErrorText, opened, useAction } from "@/components/ui";
import { playAgain, saveQuiz, useEvening, useOpinions, useQuiz } from "@/lib/backend";
import { csv, download } from "@/lib/download";
import { average, awards, correctLabels, hardQuestions, inWords, isScored, isTyped, normalise, ranking, report, teamRanking, together, wearsCrown } from "@/lib/engine";
import { OPINIONS } from "@/lib/cheers";
import { revengeQuiz, withAccepted } from "@/lib/quiz";
import { useHidden } from "./hidden";
import { Teams } from "./Teams";
import { Together } from "./Together";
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
  // First with nothing is no win: a quiz of only polls, or one that stopped early.
  const winners = teams.length > 0
    ? teams.filter((other) => other.rank === 1 && other.score > 0).map((winner) => t("Team {name}", { name: t(TOKENS[winner.team]!.name) }))
    : ranked.filter((r) => r.rank === 1 && r.player.score > 0).map((r) => r.player.name);

  /** As good as who sits on the last rock. */
  const beside = ranked.slice(3).filter((r) => r.rank === ranked[2]!.rank && r.player.score > 0);

  const crowned = winners.length > 0 && `${namesOf(winners, t)} ${winners.length > 1 ? t("share the crown") : t("takes the crown")}`;

  const given = (q: Question) => Object.values(game.answers[q.id] ?? {});
  const mine = useQuiz(game.quiz.id);
  const learned = mine ? withAccepted(mine, game.quiz) : null;

  const revenge = () => run(async () => {
    const quiz = revengeQuiz(game.quiz, hard, { suffix: t("(revenge)"), description: t("The questions most of the room got wrong.") });
    await saveQuiz(quiz);
    router.push(`/edit/${quiz.id}`);
    await opened();
  });

  const again = () => run(async () => {
    const pin = await playAgain(game.pin);
    if (pin) router.push(`/host/${pin}`);
  });
  // The phone that is the remote control can ask for it too. Not for one from before, which somebody only looks back at.
  const [known] = useState(game.again);
  useEffect(() => {
    if (game.again && game.again !== known) router.push(`/host/${game.again}`);
  }, [game.again, known, router]);

  const save = () => {
    const scored = questions.filter((r) => isScored(r.question));
    const rows: (string | number)[][] = [
      [t("Rank"), t("Name"), ...(game.teams ? [t("Team")] : []), t("Shells"), t("Right answers"), t("Best streak"), ...questions.map((r) => r.question.prompt), ...scored.map((r) => `✓ ${r.question.prompt}`)],
      ...ranked.map(({ player, rank }) => [
        rank, player.name, ...(game.teams ? [t(TOKENS[player.team ?? 0]!.name)] : []), player.score, player.correctCount, player.bestStreak,
        ...questions.map(({ question }) => {
          const a = game.answers[question.id]?.[player.id];
          return !a ? "" : question.type === "estimate" ? Number(a.text) : inWords(question, a, message);
        }),
        // One or nothing, so a column adds up.
        ...scored.map(({ question }) => (game.answers[question.id]?.[player.id]?.correct ? 1 : 0)),
      ]),
    ];
    download(`${game.quiz.title} ${t("results")}.csv`, `\ufeff${csv(rows, language)}`, "text/csv;charset=utf-8");
  };

  return (
    <main className="flex-1 py-6">
      <Bubbles />
      {game.together && ranked.length > 0 ? <Together score={together(game)} over /> : <h1 className="text-center text-4xl font-extrabold sm:text-5xl">
        {winners.length === 0
          ? t(ranked.length === 0 ? "Nobody stayed for the end" : "That was it")
          : <><bdi>{namesOf(winners, t)}</bdi> <span className="text-gold">{winners.length > 1 ? t("share the crown") : t("takes the crown")}</span></>}
      </h1>}
      {teams.length > 0 && winners.length > 0 && (
        <div className="mx-auto mt-8 max-w-4xl">
          <Teams game={game} />
        </div>
      )}
      {!game.together && (
        <div className="flex flex-wrap items-center justify-center gap-x-8">
          {ranked.some((r) => r.player.score > 0) && <div className="min-w-0 max-w-2xl flex-1 basis-80">
            <Rocks teams={teams} ranked={ranked.slice(0, 3)} />
            {beside.length > 0 && <p className="mt-3 text-center text-lg font-semibold break-words">{t("Also place {n}: {names}", { n: beside[0]!.rank, names: namesOf(beside.map((r) => r.player.name), t) })}</p>}
          </div>}
          <WholeEvening pin={game.pin} />
        </div>
      )}

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button className="btn btn-main" disabled={busy} onClick={again}>{t("Play again")}</button>
        {hard.length > 0 && <button className="btn" disabled={busy} onClick={revenge}>{hard.length === 1 ? t("Make a quiz of the hardest question") : t("Make a quiz of the {n} hardest", { n: hard.length })}</button>}
        {learned && <button className="btn" disabled={busy} onClick={() => run(() => saveQuiz(learned.quiz, learned.quiz.updatedAt))}>{t("Keep “{answers}” in the quiz", { answers: learned.added.join(", ") })}</button>}
        <button className="btn" onClick={save}>{t("Download results")}</button>
        {crowned && !game.together && (
          <SharePicture
            headline={crowned} title={game.quiz.title}
            best={ranked.slice(0, 3).map(({ player, rank }) => ({
              look: player.look, name: `${rank}. ${player.name}`, line: [t("{n} shells", { n: player.score }), ...(player.team === undefined || teams.length === 0 ? [] : [t(TOKENS[player.team]!.name)])].join(", "),
              winner: wearsCrown(rank, player.team, teams),
            }))}
          />
        )}
        <Link className="btn" href="/library">{t("Your quizzes")}</Link>
      </div>
      <ErrorText>{error}</ErrorText>


      <Opinions pin={game.pin} />
      {prizes.length > 0 && (
        <ul className="mx-auto mt-10 flex max-w-4xl flex-wrap justify-center gap-4">
          {prizes.map((p) => (
            <li key={p.title} className="card flex w-full items-center gap-3 sm:w-[calc((100%-2rem)/3)]">
              <Otter look={p.player.look} className="size-14 shrink-0" />
              <div className="min-w-0"><p className="font-bold text-gold">{message(p.title)}</p><p className="truncate text-lg font-bold"><bdi>{p.player.name}</bdi></p><p className="text-sm text-mist">{message(p.detail)}</p></div>
            </li>
          ))}
        </ul>
      )}

      <div className="mx-auto mt-10 grid max-w-5xl grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 text-2xl font-bold">{t("Everyone")}</h2>
          <ol className="space-y-1.5">
            {(game.together ? ranked.toSorted((a, b) => a.player.joinedAt - b.player.joinedAt) : ranked).map(({ player, rank }) => (
              <li key={player.id} className="flex gap-3 text-lg">{!game.together && <span className="w-7 text-right text-mist tabular-nums">{rank}</span>}<span className="flex flex-1 items-center gap-2 truncate">{player.name}{player.team !== undefined && <Token index={player.team} className="size-6" />}</span>{!game.together && <span className="font-bold tabular-nums">{player.score}</span>}</li>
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
                  {question.off ? t("This question does not count") : !isScored(question) ? t(question.type === "poll" ? (answered === 1 ? "{n} vote" : "{n} votes") : answered === 1 ? "{n} word" : "{n} words", { n: answered }) : t("{n} of {total} right", { n: correct, total: present })}
                  {average(question, given(question)) !== null && `, ${t("average vote {n}", { n: average(question, given(question))!.toLocaleString(language, { maximumFractionDigits: 1 }) })}`}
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

/** Only once somebody said something. */
function Opinions({ pin }: { pin: string }) {
  const t = useT();
  const counts = useOpinions(pin);
  if (!counts?.some((n) => n > 0)) return null;
  return (
    <section className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-2xl font-bold" aria-label={t("What the otters thought")}>
      {OPINIONS.map(({ mark, name }, i) => counts[i]! > 0 && (
        <span key={name} className="animate-pop"><span role="img" aria-label={t(name)}>{mark}</span> <span className="tabular-nums">{counts[i]}</span></span>
      ))}
    </section>
  );
}

/** Only once there is something to add up. */
function WholeEvening({ pin }: { pin: string }) {
  const t = useT();
  const night = useEvening(pin);
  if (!night || night.rounds < 2) return null;
  return (
    <section className="card mt-6 w-full max-w-2xl lg:w-auto lg:max-w-md lg:flex-1 lg:basis-80" aria-label={t("The whole evening")}>
      <h2 className="text-3xl font-extrabold">{t("The whole evening")}</h2>
      <p className="text-mist">{t("{n} games added up", { n: night.rounds })}</p>
      <ol className="mt-4 max-h-60 space-y-2 overflow-y-auto">
        {night.standings.map((s) => (
          <li key={s.name} className="flex items-center gap-4 text-xl">
            <span className="w-7 text-right text-mist tabular-nums">{s.rank}</span>
            <Otter look={s.look} className="size-11 shrink-0" />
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
    const key = question.type === "estimate" ? a.text : isTyped(question) ? normalise(text) || text : (question.type === "order" ? a.choices : a.choices.toSorted()).join();
    if (isTyped(question) && !a.correct && hidden.has(key)) continue;
    const group = groups.get(key) ?? { text, correct: a.correct === true, names: [] };
    group.names.push(player.name);
    groups.set(key, group);
  }
  const rows = [...groups].sort(([, a], [, b]) => Number(b.correct) - Number(a.correct) || b.names.length - a.names.length);
  const say = useAnswerText(question.type);
  const right = correctLabels(question);
  return (
    <div className="mt-2 mb-1 space-y-1.5 border-l-4 border-moss pl-3">
      {right.length > 0 && !rows.some(([, r]) => r.correct) && <p><T text="Nobody had {answer}" answer={<strong>{right.map(say).join(question.type === "order" ? " > " : " / ")}</strong>} /></p>}
      {rows.map(([key, r]) => (
        <p key={key} className="break-words">
          <strong className={r.correct ? "text-yes" : ""}>{say(r.text)}{r.correct && " ✓"}</strong> <span className="text-mist">{r.names.join(", ")}</span>
        </p>
      ))}
    </div>
  );
}

/** The best three sit on rocks in the water; higher rock, higher rank. */
function Rocks({ ranked, teams }: { ranked: ReturnType<typeof ranking>; teams: ReturnType<typeof teamRanking> }) {
  const t = useT();
  const spots = [
    { side: "left-1/2 -translate-x-1/2", top: 0, size: "size-28 sm:size-32", delay: 1.4 },
    { side: "right-[62%] max-w-[37%]", top: 8.125, size: "size-22 sm:size-26", delay: 0.8 },
    { side: "left-[62%] max-w-[37%]", top: 11.875, size: "size-20 sm:size-22", delay: 0.2 },
  ];
  return (
    <div className="relative mt-6 h-[23rem] w-full max-w-2xl">
      <svg viewBox="0 0 600 368" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
        <g fill="#cdb7a6" stroke="#6b4636" strokeWidth="4">
          <path d="M55 380Q50 226 110 222h64q58 4 60 158z" />
          <path d="M374 380Q376 272 424 268h70q54 4 58 112z" />
          <path d="M196 380Q188 126 244 118h112q56 8 48 262z" />
        </g>
        <path className="fill-wave" d="M0 368Q30 340 80 346t100 0 100 0 100 0 100 0 60 4 60 18z" />
      </svg>
      {ranked.map(({ player, rank }, i) => {
        const spot = spots[i]!;
        return (
          <div key={player.id} className={`absolute w-36 text-center sm:w-40 ${spot.side}`} style={{ top: `${spot.top}rem` }}>
            <div className="animate-pop" style={{ animationDelay: `${spot.delay}s` }}>
              <Otter look={player.look} mood={wearsCrown(rank, player.team, teams) ? "winner" : undefined} className={`mx-auto ${spot.size}`} />
              <div className="mt-3 rounded-2xl bg-paper px-1.5 py-1 text-bark">
                <p className={`truncate font-bold ${player.name.length > 11 ? "text-sm leading-6" : ""}`}>{rank}. <bdi>{player.name}</bdi></p>
                <p className="font-semibold">{t("{n} shells", { n: player.score })}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Bubbles() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-10 overflow-hidden motion-reduce:hidden">
      {Array.from({ length: 36 }, (_, i) => (
        <span
          key={i} className="absolute top-0 size-4 animate-fall rounded-full"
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
