"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BODIES, EYES, HATS, Owl, randomLook } from "@/components/Owl";
import { useSecondsLeft } from "@/components/MoonTimer";
import { Token, TOKENS } from "@/components/Token";
import { Counter, ErrorText, Notice, useAction } from "@/components/ui";
import { answerQuestion, joinGame, pickTeam, removePlayer, useGameExists, usePlayerGame } from "@/lib/backend";
import { MAX_NAME } from "@/lib/engine";
import { lastSeat, leaveSeat, rememberedMe, rememberMe, seatInTab, takeSeat } from "@/lib/seat";
import { play } from "@/lib/sound";
import { useWakeLock } from "@/lib/wake-lock";
import { Connection } from "@/components/Connection";
import type { Look, PlayerView } from "@/lib/types";

export default function PlayPage() {
  const { pin } = useParams<{ pin: string }>();
  const [playerId, setPlayerId] = useState<string | null | undefined>(undefined);
  useEffect(() => setPlayerId(seatInTab(pin)), [pin]);
  const exists = useGameExists(pin);
  const view = usePlayerGame(pin, playerId ?? null);

  const sit = (id: string | null) => {
    if (id) takeSeat(pin, id);
    else leaveSeat(pin);
    setPlayerId(id);
  };

  if (exists === undefined || playerId === undefined) return null;
  if (!exists)
    return <Notice title="No game with that PIN"><p className="mb-5">Check the six digits on the big screen.</p><Link className="btn btn-main" href="/">Try again</Link></Notice>;
  if (!playerId) return <JoinForm pin={pin} onJoined={sit} />;
  if (view === undefined) return null;
  if (view === null)
    return <Notice title="You left the tree"><p className="mb-5">You are no longer in this game.</p><button className="btn btn-main" onClick={() => sit(null)}>Join again</button></Notice>;
  return <Game view={view} playerId={playerId} onLeave={() => { sit(null); void removePlayer(pin, playerId).catch(() => {}); }} />;
}

function JoinForm({ pin, onJoined }: { pin: string; onJoined: (id: string) => void }) {
  const [name, setName] = useState("");
  const [look, setLook] = useState<Look>({ body: 0, eyes: 0, hat: 0 });
  const { run, error, busy } = useAction();
  useEffect(() => {
    const me = rememberedMe();
    setLook(me?.look ?? randomLook());
    if (me) setName(me.name);
  }, []);
  const [earlier, setEarlier] = useState<string | null>(null);
  useEffect(() => setEarlier(lastSeat(pin)), [pin]);
  const before = usePlayerGame(pin, earlier);
  const cycle = (part: keyof Look, count: number) => setLook((l) => ({ ...l, [part]: (l[part] + 1) % count }));
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 p-5">
      <p className="text-center text-mist">Game <span className="font-bold tracking-widest text-paper">{pin}</span></p>
      {earlier && before && (
        <button className="card flex items-center gap-4 border-2 border-amber text-left" onClick={() => onJoined(earlier)}>
          <Owl look={before.me.look} className="size-16 shrink-0" />
          <span className="min-w-0">
            <span className="block truncate text-xl font-bold">Carry on as {before.me.name}</span>
            <span className="text-mist">Your seat and {before.me.score} acorns are still here.</span>
          </span>
        </button>
      )}
      <Owl look={look} className="mx-auto size-40 animate-bob" />
      <div className="grid grid-cols-3 gap-2">
        <button className="btn flex-col gap-0" onClick={() => cycle("body", BODIES.length)}><span>Feathers</span><span className="h-2 w-8 rounded-full" style={{ background: BODIES[look.body] }} /></button>
        <button className="btn flex-col gap-0" onClick={() => cycle("eyes", EYES.length)}><span>Eyes</span><span className="text-xs font-normal text-mist">{EYES[look.eyes]}</span></button>
        <button className="btn flex-col gap-0" onClick={() => cycle("hat", HATS.length)}><span>Extra</span><span className="text-xs font-normal text-mist">{HATS[look.hat]}</span></button>
      </div>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); play("hoot"); run(async () => { const id = await joinGame(pin, { name, look }); rememberMe({ name: name.trim(), look }); onJoined(id); }); }}>
        <input className="field text-center text-2xl font-bold" aria-label="Your name" placeholder="Your name" autoComplete="nickname" maxLength={MAX_NAME} value={name} onChange={(e) => setName(e.target.value)} />
        <ErrorText>{error}</ErrorText>
        <button className="btn btn-main w-full text-xl" disabled={!name.trim() || busy}>Take a seat</button>
      </form>
    </main>
  );
}

function Game({ view, playerId, onLeave }: { view: PlayerView; playerId: string; onLeave: () => void }) {
  const { phase, me, question, result } = view;
  useWakeLock(phase !== "finished");
  const heard = useRef("");
  useEffect(() => {
    const key = `${phase}:${view.index}`;
    if (phase === "reveal" && result && result.correct !== null && heard.current !== key)
      play(result.correct ? "right" : "wrong");
    heard.current = key;
  }, [phase, view.index, result]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <Connection />
      <header className="flex items-center gap-3 px-4 py-3">
        <Owl look={me.look} className="size-11" />
        <span className="min-w-0 flex-1 truncate text-lg font-bold">{me.name}</span>
        {me.team !== undefined && <Token index={me.team} className="size-8" />}
        {me.streak >= 2 && <span className="rounded-full bg-moss px-3 py-1 text-sm font-semibold">{me.streak} in a row</span>}
        <span className="rounded-full bg-paper px-3 py-1 font-bold text-bark"><Counter value={me.score} /> 🌰</span>
      </header>
      <main className="flex flex-1 flex-col px-4 pb-6">
        {phase === "lobby" && (
          <Centre>
            <Owl look={me.look} className="mx-auto size-44 animate-bob" />
            <h1 className="mt-5 text-3xl font-bold">You&rsquo;re in, {me.name}</h1>
            <p className="mt-2 text-lg text-mist">Look for your owl on the big screen. {view.title} starts soon.</p>
            {view.teamCount > 0 && <TeamPicker view={view} playerId={playerId} />}
            {view.nextPin && <><p className="mt-8 text-lg">The host has opened another game.</p><NextGame key={view.nextPin} pin={view.nextPin} me={me} /></>}
            <button className="btn btn-quiet mt-8" onClick={onLeave}>Leave the game</button>
          </Centre>
        )}
        {phase === "ready" && question && (
          <Centre key={question.id}>
            <p className="text-mist">Question {view.index + 1} of {view.total}</p>
            <h1 className="mt-3 text-3xl font-bold break-words">{question.prompt}</h1>
            {question.double && <p className="mt-4 text-xl font-bold text-amber">Double acorns</p>}
            <p className="mt-6 text-mist">Options coming up…</p>
          </Centre>
        )}
        {phase === "question" && question && (view.myAnswer
          ? <Centre>
              <p className="text-6xl" aria-hidden>🌙</p>
              <h1 className="mt-4 text-3xl font-bold">Answer&rsquo;s in</h1>
              <p className="mt-2 text-lg text-mist">{view.myAnswer.bigHoot ? "With a Big Hoot. Brave." : "Now try to look calm."}</p>
            </Centre>
          : <AnswerForm key={question.id} view={view} question={question} playerId={playerId} />)}
        {(phase === "reveal" || phase === "standings") && result && <Result view={view} result={result} />}
        {phase === "finished" && (
          <Centre>
            <Owl look={me.look} className="mx-auto size-40 animate-bob" />
            <p className="mt-4 text-xl text-mist">You finished</p>
            <h1 className="text-6xl font-extrabold text-amber">{ordinal(me.rank)}</h1>
            <p className="mt-3 text-lg">{me.score} acorns and {me.correctCount} right {me.correctCount === 1 ? "answer" : "answers"}, among {view.playerCount} {view.playerCount === 1 ? "owl" : "owls"}.</p>
            <TeamLine view={view} />
            {view.nextPin
              ? <div className="mt-8"><NextGame key={view.nextPin} pin={view.nextPin} me={me} /></div>
              : <p className="mt-6 text-mist">Stay here for another round: the next game shows up by itself.</p>}
            <Link className="btn btn-quiet mt-4" href="/">Done</Link>
          </Centre>
        )}
      </main>
    </div>
  );
}

/** One tap instead of a new PIN, with the same name and owl. */
function NextGame({ pin, me }: { pin: string; me: PlayerView["me"] }) {
  const router = useRouter();
  const { run, error, busy } = useAction();
  const go = () => run(async () => {
    if (!seatInTab(pin)) takeSeat(pin, await joinGame(pin, { name: me.name, look: me.look }));
    router.push(`/play/${pin}`);
  });
  return (
    <div className="mt-4 animate-pop">
      <button className="btn btn-main min-h-14 w-full text-xl" disabled={busy} onClick={() => { play("hoot"); go(); }}>Join the next game</button>
      <ErrorText>{error}</ErrorText>
      {error && <Link className="btn mt-2" href={`/play/${pin}`}>Join with another name</Link>}
    </div>
  );
}

function TeamPicker({ view, playerId }: { view: PlayerView; playerId: string }) {
  const { run, error, busy } = useAction();
  return (
    <fieldset className="mt-6" disabled={busy}>
      <legend className="mx-auto mb-2 text-lg font-bold">Your team</legend>
      <div className="grid grid-cols-2 gap-2">
        {Array.from({ length: view.teamCount }, (_, team) => (
          <button
            key={team} aria-pressed={view.me.team === team} onClick={() => run(() => pickTeam(view.pin, playerId, team))}
            className={`flex items-center gap-3 rounded-2xl p-3 text-left font-bold ${view.me.team === team ? "bg-paper text-bark" : "bg-moss"}`}
          >
            <Token index={team} />
            <span>{TOKENS[team]!.name}<span className="block text-sm font-normal opacity-75">{view.teams.find((t) => t.team === team)?.players ?? 0} in</span></span>
          </button>
        ))}
      </div>
      <ErrorText>{error}</ErrorText>
    </fieldset>
  );
}

function TeamLine({ view }: { view: PlayerView }) {
  const mine = view.teams.find((t) => t.team === view.me.team);
  if (!mine) return null;
  return <p className="mt-2 text-lg">Team {TOKENS[mine.team]!.name} is <strong>{ordinal(mine.rank)}</strong> of {view.teams.length} with {mine.score}</p>;
}

function Centre({ children }: { children: React.ReactNode }) {
  return <div className="my-auto animate-rise text-center">{children}</div>;
}

function AnswerForm({ view, question, playerId }: { view: PlayerView; question: NonNullable<PlayerView["question"]>; playerId: string }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [bigHoot, setBigHoot] = useState(false);
  const typed = question.type === "text" || question.type === "estimate";
  const seconds = useSecondsLeft(view.phaseEndsAt);
  const { run, error, busy } = useAction();
  const send = (choices: string[]) => {
    play("tap");
    run(() => answerQuestion(view.pin, playerId, { questionId: question.id, choices, text, bigHoot }));
  };
  return (
    <form className="flex flex-1 animate-rise flex-col gap-4" onSubmit={(e) => { e.preventDefault(); send(picked); }}>
      <div className="flex items-start gap-3">
        <h1 className="flex-1 text-2xl font-bold break-words">{question.prompt}</h1>
        <span className={`rounded-full px-3 py-1 text-xl font-extrabold tabular-nums ${seconds <= 5 ? "bg-bad text-bark" : "bg-moss"}`} role="timer" aria-label={`${seconds} seconds left`}>{seconds}</span>
      </div>
      {question.multiple && <p className="text-mist">Pick every right answer, then send.</p>}

      {question.type === "estimate" ? (
        <label className="flex items-center gap-3 text-2xl font-bold">
          <input className="field text-3xl font-extrabold" type="number" step="any" aria-label="Your estimate" placeholder="Your guess" autoFocus autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
          {question.unit}
        </label>
      ) : question.type === "text" ? (
        <input className="field text-2xl font-bold" aria-label="Your answer" placeholder="Type your answer" autoFocus autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={80} value={text} onChange={(e) => setText(e.target.value)} />
      ) : (
        <div className="flex flex-1 flex-col gap-3">
          {question.options.map((option, i) => {
            const on = picked.includes(option.id);
            return (
              <button
                key={option.id} type="button" disabled={busy} aria-pressed={question.multiple ? on : undefined}
                onClick={() => question.multiple ? setPicked(on ? picked.filter((p) => p !== option.id) : [...picked, option.id]) : send([option.id])}
                className={`flex min-h-16 max-h-32 flex-1 items-center gap-4 rounded-2xl p-3 text-left text-xl font-bold transition active:scale-[.98] ${on ? "bg-amber text-bark" : "bg-paper text-bark"}`}
              >
                <Token index={i} className="size-12" />
                <span className="min-w-0 break-words">{option.text}</span>
                {on && <span className="ml-auto pr-2" aria-hidden>✓</span>}
              </button>
            );
          })}
        </div>
      )}
      {(question.multiple || typed) && (
        <button className="btn btn-main min-h-14 text-xl" disabled={busy || (typed ? !text.trim() : picked.length === 0)}>Send</button>
      )}
      <ErrorText>{error}</ErrorText>
      {question.type !== "poll" && view.me.bigHootAvailable && (
        <button
          type="button" aria-pressed={bigHoot} onClick={() => { if (!bigHoot) play("hoot"); setBigHoot(!bigHoot); }}
          className={`rounded-2xl border-2 px-4 py-3 text-left ${bigHoot ? "border-amber bg-amber/20" : "border-moss"}`}
        >
          <span className="font-bold">{bigHoot ? "Big Hoot is on" : "Use your Big Hoot"}</span>
          <span className="block text-sm text-mist">Once per game, before you answer. Right doubles your acorns, wrong costs 50.</span>
        </button>
      )}
    </form>
  );
}

function Result({ view, result }: { view: PlayerView; result: NonNullable<PlayerView["result"]> }) {
  const poll = result.correct === null;
  return (
    <Centre>
      <div className="mx-auto grid size-24 animate-pop place-items-center rounded-full text-5xl font-extrabold text-bark" style={{ background: poll ? "var(--color-mist)" : result.correct ? "var(--color-good)" : "var(--color-bad)" }} aria-hidden>
        {poll ? "~" : result.correct ? "✓" : "✕"}
      </div>
      <h1 className="mt-5 text-4xl font-extrabold">{poll ? "Thanks for voting" : result.correct && view.question?.type === "estimate" ? "Close enough" : result.correct ? "Spot on" : view.myAnswer ? "Not this time" : "Time flew by"}</h1>
      {!poll && <p className="mt-2 text-2xl font-bold text-amber">{result.points > 0 ? "+" : ""}{result.points} acorns</p>}
      {!poll && (!result.correct || view.question?.type === "estimate") && result.answers.length > 0 && <p className="mt-4 text-lg break-words">Right answer: <strong>{result.answers.join(", ")}</strong></p>}
      {result.note && <p className="mx-auto mt-4 max-w-sm text-mist">{result.note}</p>}
      <p className="mt-6 text-lg">You are <strong>{ordinal(view.me.rank)}</strong> of {view.playerCount}</p>
      <TeamLine view={view} />
    </Centre>
  );
}

function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
}
