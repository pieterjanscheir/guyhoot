"use client";
import { T, useAnswerText, useLanguage, useMessage, useT, type Text } from "@/lib/i18n";
import { namesOf } from "@/components/RecentGames";
import { Accepted } from "@/components/Accepted";
import { JoinCode } from "./Room";
import { BreakClock, BubbleTimer } from "@/components/BubbleTimer";
import { ClipPlayer } from "@/components/ClipPlayer";
import { PictureBoard } from "@/components/PictureBoard";
import { SlowPicture } from "@/components/SlowPicture";
import { useHidden } from "./hidden";
import { Token, TOKENS } from "@/components/Token";
import { Otter } from "@/components/Otter";
import { ConfirmButton, ErrorText, useAction } from "@/components/ui";
import { acceptAnswer, voteOn } from "@/lib/backend";
import { amount, askedNow, average, breakEnds, currentQuestion, distance, fastest, grouped, isMultiple, secondsFor, shownOptions, stragglers } from "@/lib/engine";
import { readPlace } from "@/lib/spot";
import type { Answer, Game, Question } from "@/lib/types";

const INTRO: Partial<Record<Question["type"], Text>> = {
  text: "Get ready to type",
  estimate: "The closest guess wins",
  poll: "Just a poll, vote as you like",
  order: "Put them in the right order",
  cloud: "One word from everyone",
  pin: "Tap the right spot on your phone",
};

export function Round({ game }: { game: Game }) {
  const t = useT();
  const q = currentQuestion(game)!;
  const answers = Object.values(game.answers[q.id] ?? {});
  const total = askedNow(game).length;
  const { phase } = game;
  /** Then the fact has to fit below the rest. */
  const full = phase === "reveal" && !!q.note;
  /** On an upright tablet the picture stands above the options, so it has to leave them room. */
  const height = `${full ? "max-h-[42vh]" : "max-h-[52vh]"} ${q.options.length > 0 ? "max-lg:max-h-[26vh] low:max-h-[52vh]" : ""}`;
  const waiting = stragglers(game);
  const first = fastest(game);
  const language = useLanguage();

  const rest = breakEnds(q, game.phaseStartedAt);

  if (q.type === "slide")
    return (
      <main className={`grid flex-1 items-center gap-8 py-8 text-center ${q.image ? "lg:grid-cols-2 low:grid-cols-2" : ""}`}>
        {q.image && <img src={q.image} alt="" className="mx-auto max-h-[70vh] rounded-3xl object-contain" />}
        <div className="animate-rise">
          <h1 className="mx-auto max-w-5xl text-4xl font-extrabold break-words sm:text-6xl">{q.prompt}</h1>
          {q.note && <p className="mx-auto mt-6 max-w-3xl text-2xl break-words sm:text-3xl">{q.note}</p>}
          {rest !== null && <BreakClock endsAt={rest} className="mt-8 text-7xl sm:text-9xl" />}
          {rest !== null && !game.locked && (
            <div className="mx-auto mt-10 flex w-fit items-center gap-6 rounded-2xl bg-paper p-4 text-left text-bark">
              <p className="text-xl">{t("Play along from here?")}<br /><T text="Go to {site} and enter" site={<strong>{location.host}</strong>} /> <strong className="text-3xl tabular-nums">{game.pin}</strong></p>
              <JoinCode pin={game.pin} />
            </div>
          )}
          {q.clip && <ClipPlayer key={q.id} src={q.clip} playing className="mx-auto mt-8" />}
        </div>
      </main>
    );

  if (phase === "ready")
    return (
      <main className="grid flex-1 place-items-center py-8 text-center">
        {/* Fetched early, so the sound starts together with the clock. */}
        {q.clip && <audio src={q.clip} preload="auto" className="hidden" />}
        <div className="animate-rise">
          {q.double && <p className="mb-4 inline-block rounded-full bg-amber px-5 py-1.5 text-xl font-bold text-bark">{t("Double shells")}</p>}
          <h1 className="mx-auto max-w-5xl text-4xl font-extrabold break-words sm:text-6xl">{q.prompt}</h1>
          <p className="mt-6 text-2xl break-words text-mist">{q.among ? t("Only for {names}", { names: namesOf(q.among, t) }) : t(INTRO[q.type] ?? (isMultiple(q) ? "More than one answer is right" : "One answer is right"))}</p>
        </div>
      </main>
    );

  return (
    <main className={`flex flex-1 flex-col ${full ? "gap-4 pt-4 pb-1 max-sm:gap-6" : "gap-6 py-6"} low:gap-5 low:py-1`}>
      <div className="relative flex items-center gap-6">
        {/* In the gap below, so the answers stay where they are and nothing covers them. */}
        {waiting.length > 0 && <p className="absolute top-full right-0 max-w-full animate-rise truncate leading-6 text-xl font-bold text-gold low:leading-5 low:text-lg">{t("Waiting for {names}", { names: waiting.join(" & ") })}</p>}
        {first && <p className="order-last line-clamp-3 max-w-[30%] shrink-0 animate-rise text-right text-xl leading-tight font-bold break-words text-gold low:text-lg">⚡ {t("{name} was first, in {s} s", { name: first.name, s: (first.ms / 1000).toLocaleString(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })}</p>}
        <div className="min-w-0 flex-1 space-y-4">
          <h1 className={`font-extrabold break-words ${q.prompt.length > 120 ? "text-2xl sm:text-3xl" : "text-3xl sm:text-5xl"}`}>{q.prompt}</h1>
          {q.clip && <ClipPlayer key={q.id} src={q.clip} playing={phase === "question"} />}
        </div>
        {phase === "question" && game.phaseEndsAt !== null && (
          <div className="shrink-0 text-center">
            <BubbleTimer startedAt={game.phaseStartedAt} endsAt={game.phaseEndsAt} className="mx-auto size-24 sm:size-32" />
            <p className="mt-1 text-xl font-semibold">{t("{n} of {total} in", { n: answers.length, total })}</p>
          </div>
        )}
      </div>
      <div className={`grid flex-1 items-center gap-6 ${q.image && q.type !== "pin" ? "lg:grid-cols-2 low:grid-cols-2" : ""}`}>
        {q.image && q.type !== "pin" && (q.slow
          ? <SlowPicture src={q.image} startedAt={game.phaseStartedAt} seconds={secondsFor(game, q)} clear={phase === "reveal"} className={height} />
          : <img src={q.image} alt="" className={`mx-auto rounded-3xl object-contain ${height}`} />)}
        {q.type === "estimate"
          ? <Estimates q={q} game={game} reveal={phase === "reveal"} />
          : q.type === "pin"
          ? <Pins q={q} game={game} reveal={phase === "reveal"} />
          : q.type === "cloud"
          ? <Cloud pin={game.pin} question={q.id} answers={answers} reveal={phase === "reveal"} />
          : q.type === "order"
          ? <Order q={q} pin={game.pin} answers={answers} reveal={phase === "reveal"} />
          : q.type === "text"
          ? <TypedAnswers pin={game.pin} q={q} answers={answers} reveal={phase === "reveal"} />
          : <Options q={q} answers={answers} reveal={phase === "reveal"} />}
      </div>
      {q.off && <p role="status" className="animate-rise rounded-2xl bg-pine px-6 py-4 text-center text-2xl font-bold text-gold">{t("This question does not count")}. {t("Everyone is back where they were.")}</p>}
      {phase === "reveal" && q.note && <p className="animate-rise rounded-2xl bg-pine px-6 py-4 text-xl"><strong className="text-gold">{t("Did you know?")}</strong> {q.note}</p>}
    </main>
  );
}

function Options({ q, answers, reveal }: { q: Question; answers: Answer[]; reveal: boolean }) {
  const t = useT();
  const message = useMessage();
  const tight = isTight(q);
  const language = useLanguage();
  const mean = reveal ? average(q, answers) : null;
  if (q.options.some((o) => o.image)) return <PictureOptions q={q} answers={answers} reveal={reveal} />;
  return (
    <div>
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
              <span className="min-w-0 flex-1 break-words">{q.type === "boolean" ? message(option.text) : option.text}</span>
              {reveal && right && <span className="rounded-full bg-[#2f6b45] px-4 py-1 text-lg text-white">{t("✓ Right")}</span>}
              {reveal && <span className="tabular-nums" aria-label={t(votes === 1 ? "{n} vote" : "{n} votes", { n: votes })}>{votes}</span>}
            </div>
          </li>
        );
      })}
    </ul>
    {mean !== null && <p className="mt-4 animate-rise text-center text-3xl font-bold">{t("Average: {n}", { n: mean.toLocaleString(language, { maximumFractionDigits: 1 }) })}</p>}
    </div>
  );
}

/** Many options, or long ones, still have to fit on a 720p projector without scrolling. */
const isTight = (q: Question) => q.options.length > 4 || q.options.some((o) => o.text.length > 60);

/** Side by side, and all of them on one screen. */
function PictureOptions({ q, answers, reveal }: { q: Question; answers: Answer[]; reveal: boolean }) {
  const t = useT();
  const { length } = q.options;
  /** Labels of two lines take the place of a part of the picture. */
  const wordy = length > 4 && !!q.image && q.options.some((o) => o.text.length > 12);
  const height = wordy ? "h-[5vh]" : length > 4 && q.image ? "h-[7.5vh]" : length > 3 || q.image ? "h-[16vh]" : "h-[45vh]";
  return (
    <ul className={`grid gap-3 ${length === 2 || length === 4 || q.image ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3"}`}>
      {q.options.map((option, i) => {
        const votes = answers.filter((a) => a.choices.includes(option.id)).length;
        const right = q.correct.includes(option.id);
        return (
          <li key={option.id} className={`relative flex animate-rise flex-col rounded-2xl bg-paper text-bark ${wordy ? "gap-1 p-2" : "gap-2 p-3"} ${reveal && right ? "outline-6 outline-yes" : ""} ${reveal && q.type !== "poll" && !right ? "opacity-60" : ""}`} style={{ animationDelay: `${i * 70}ms` }}>
            {option.image && <img src={option.image} alt={option.text ? "" : t("Picture {n}", { n: i + 1 })} className={`w-full object-contain ${height}`} />}
            <div className={`mt-auto flex items-center gap-3 font-bold ${wordy ? "text-lg leading-tight" : "text-xl sm:text-2xl"}`}>
              <Token index={i} className={wordy ? "size-8" : "size-10"} />
              <span className="min-w-0 flex-1 break-words">{option.text}</span>
              {reveal && right && <span className={`rounded-full bg-[#2f6b45] px-3 py-0.5 text-lg text-white ${option.image ? "absolute top-2 right-2" : ""}`}>{t("✓ Right")}</span>}
              {reveal && <span className="tabular-nums" aria-label={t(votes === 1 ? "{n} vote" : "{n} votes", { n: votes })}>{votes}</span>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Mixed while everyone thinks; then the right order, each with its place. */
function Order({ q, pin, answers, reveal }: { q: Question; pin: string; answers: Answer[]; reveal: boolean }) {
  const t = useT();
  const shown = shownOptions(q, pin);
  const tight = isTight(q);
  return (
    <div>
      <ol className={tight ? "space-y-2" : "space-y-3"}>
        {(reveal ? q.options : shown).map((option, i) => (
          <li key={option.id} className={`flex animate-rise items-center gap-4 rounded-2xl bg-paper px-4 font-bold text-bark ${tight ? "min-h-14 py-1 text-xl sm:text-2xl" : "min-h-18 py-2 text-2xl sm:text-3xl"}`} style={{ animationDelay: `${i * 70}ms` }}>
            {reveal && <span className="w-8 text-right tabular-nums">{i + 1}</span>}
            <Token index={shown.indexOf(option)} className={tight ? "size-10" : "size-13"} />
            {option.image && <img src={option.image} alt="" className={`max-w-[40%] object-contain ${tight ? "h-14" : "h-20"}`} />}
            <span className="min-w-0 flex-1 break-words">{option.text}</span>
          </li>
        ))}
      </ol>
      {reveal && <p className="mt-4 text-center text-2xl">{t("{n} got it", { n: answers.filter((a) => a.correct).length })}</p>}
    </div>
  );
}

/** Bigger means more people typed it. Nothing shows before the end, so nobody copies. */
function Cloud({ pin, question, answers, reveal }: { pin: string; question: string; answers: Answer[]; reveal: boolean }) {
  const t = useT();
  const [hidden, hide] = useHidden(pin, question);
  const { run, error, busy } = useAction();
  if (!reveal) return <p className="text-center text-3xl text-mist">{t("Type a word on your phone")}</p>;
  const words = grouped(answers).filter((w) => !hidden.has(w.key)).slice(0, 40);
  if (words.length === 0 && hidden.size === 0) return <p className="text-center text-3xl text-mist">{t("Nobody found a word")}</p>;
  const most = words[0]?.count ?? 1;
  return (
    <>
      <ul className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2" aria-label={t("Everyone's words")}>
        {words.map((w, i) => (
          <li key={w.text} className="max-w-full animate-pop rounded-2xl px-4 leading-tight font-extrabold break-words text-bark" style={{ fontSize: `${1.4 + 2.6 * (w.count / most)}rem`, background: TOKENS[i % TOKENS.length]!.color, animationDelay: `${i * 40}ms` }}>
            <button className="max-w-full rounded-lg break-words hover:line-through" title={t("Hide this")} onClick={() => hide(w.key)}>{w.text}{w.count > 1 && <span className="sr-only">, {t("{n} times", { n: w.count })}</span>}</button>
          </li>
        ))}
      </ul>
      {words.length > 1 && (
        <p className="mt-8 text-center">
          <button className="btn text-lg" disabled={busy} title={t("The words given most become the options of a poll")} onClick={() => run(() => voteOn(pin, question, words.map((w) => w.key)))}>{t("Vote on these")}</button>
        </p>
      )}
      <ErrorText>{error}</ErrorText>
    </>
  );
}

function TypedAnswers({ pin, q, answers, reveal }: { pin: string; q: Question; answers: Answer[]; reveal: boolean }) {
  const t = useT();
  const [hidden, hide] = useHidden(pin, q.id);
  const { run, error, busy } = useAction();
  if (!reveal) return <p className="text-center text-3xl text-mist">{t("Type your answer on your phone")}</p>;
  const others = grouped(answers.filter((a) => !a.correct)).filter((o) => !hidden.has(o.key)).slice(0, 8);
  return (
    <div className="text-center">
      <p className="inline-block max-w-full animate-pop rounded-3xl bg-good px-10 py-5 text-4xl font-extrabold break-words text-bark sm:text-5xl">{q.accepted[0]}</p>
      <p className="mt-4 text-2xl">{t("{n} got it", { n: answers.filter((a) => a.correct).length })}</p>
      {others.length > 0 && (
        <ul className="mt-6 flex flex-wrap justify-center gap-2 text-xl" aria-label={t("Other answers")}>
          {others.map((o) => (
            <li key={o.text} className="flex max-w-full items-center rounded-full bg-moss">
              <button className="min-w-0 py-1.5 pl-4 break-words hover:line-through" title={t("Hide this")} onClick={() => hide(o.key)}>{o.text}{o.count > 1 && ` ×${o.count}`}</button>
              {q.off ? <span className="w-4" /> : <ConfirmButton className="btn-quiet !min-h-11 !rounded-full !px-4" label={t("Count “{answer}” as right", { answer: o.text })} disabled={busy} confirm={t("Count as right?")} onConfirm={() => run(() => acceptAnswer(pin, q.id, o.text))}>{t("Right?")}</ConfirmButton>}
            </li>
          ))}
        </ul>
      )}
      {!q.off && <Accepted answers={grouped(answers.filter((a) => a.before))} disabled={busy} onUndo={(text) => void run(() => acceptAnswer(pin, q.id, text, true))} />}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

/** Every otter sits where it tapped. */
function Pins({ q, game, reveal }: { q: Question; game: Game; reveal: boolean }) {
  const t = useT();
  const given = Object.entries(game.answers[q.id] ?? {}).flatMap(([id, a]) => {
    const player = game.players[id];
    const at = readPlace(a.text);
    return player && at ? [{ ...at, id, right: a.correct, mark: <Otter look={player.look} className={Object.keys(game.players).length > 20 ? "size-7" : "size-12"} /> }] : [];
  });
  return (
    <div className="text-center">
      <PictureBoard src={q.image!} spot={reveal ? q.spot : undefined} pins={reveal ? given : []} className="max-h-[50vh]" />
      {reveal && <p className="mt-4 text-2xl">{t("{n} got it", { n: given.filter((g) => g.right).length })}</p>}
    </div>
  );
}

/** Every otter lands on a number line; the post marks the true value. */
function Estimates({ q, game, reveal }: { q: Question; game: Game; reveal: boolean }) {
  const t = useT();
  const say = useAnswerText("estimate");
  if (!reveal) return <p className="text-center text-3xl text-mist">{q.unit ? t("Type your best guess in {unit}", { unit: q.unit }) : t("Type your best guess")}</p>;
  const target = q.target ?? 0;
  const guesses = Object.entries(game.answers[q.id] ?? {})
    .map(([id, a]) => ({ player: game.players[id], answer: a, value: Number(a.text), off: distance(Number(a.text), target) }))
    .filter((g) => g.player)
    .sort((a, b) => a.off - b.off);
  // One wild guess must not squash everyone else: scale to the middle of the pack.
  const typical = guesses[Math.floor(guesses.length * 0.75)]?.off ?? 0;
  const reach = Math.max(typical * 1.25, Math.abs(target) * 0.02, 1);
  const place = (value: number) => 50 + Math.max(-46, Math.min(46, ((value - target) / reach) * 46));
  const shown = guesses.slice(0, 8);
  return (
    <div>
      <p className="mx-auto w-fit max-w-full animate-pop rounded-3xl bg-good px-6 py-4 text-center text-4xl break-words sm:px-10 font-extrabold text-bark sm:text-5xl">{say(amount(target, q.unit))}</p>
      <div className="relative mx-12 mt-3 h-56" aria-hidden>
        <span className="absolute left-1/2 h-44 w-1 -translate-x-1/2 bg-yes" />
        <span className="absolute inset-x-0 top-44 h-3 rounded-full bg-wave" />
        {shown.toReversed().map(({ player, answer, value }, i) => (
          <div key={player!.id} className="absolute w-24 -translate-x-1/2 text-center" style={{ left: `${place(value)}%`, top: `${6.75 - ((shown.length - 1 - i) % 2) * 3.25}rem` }}>
            <Otter look={player!.look} className={`mx-auto size-16 animate-pop ${answer.correct ? "" : "opacity-55"}`} />
          </div>
        ))}
      </div>
      <ol className="flex flex-wrap justify-center gap-2 text-xl">
        {shown.map(({ player, answer, value }) => (
          <li key={player!.id} className={`rounded-full px-4 py-1.5 ${answer.correct ? "bg-good font-bold text-bark" : "bg-moss"}`}>{player!.name}: {say(amount(value))}</li>
        ))}
      </ol>
      {guesses.length > shown.length && <p className="mt-2 text-center text-mist">{t("and {n} more", { n: guesses.length - shown.length })}</p>}
    </div>
  );
}
