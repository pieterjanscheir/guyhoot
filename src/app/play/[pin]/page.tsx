"use client";
import { ordinal, T, useLanguage, useMessage, useT } from "@/lib/i18n";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { BODIES, EYES, HATS, Otter, Reaction, randomLook } from "@/components/Otter";
import { NewVersion } from "@/components/NewVersion";
import { AnswerForm } from "@/components/player/AnswerForm";
import { Opinion } from "@/components/player/Opinion";
import { Review } from "@/components/player/Review";
import { CheerBar } from "@/components/player/CheerBar";
import { cheerable } from "@/lib/cheers";
import { SharePicture } from "@/components/SharePicture";
import { Slide } from "@/components/player/Slide";
import { Centre, Result, TeamLine } from "@/components/player/Result";
import { Stars } from "@/components/Stars";
import { Token, TOKENS } from "@/components/Token";
import { Counter, ErrorText, Notice, useAction } from "@/components/ui";
import { answerQuestion, joinGame, moveSeat, pickTeam, removePlayer, useDoor, usePlayerGame, useTeamSizes } from "@/lib/backend";
import { BreakClock } from "@/components/BubbleTimer";
import { breakEnds, isTyped, shortName, wearsCrown } from "@/lib/engine";
import { randomName } from "@/lib/names";
import { lastSeat, leaveSeat, rememberedMe, rememberMe, seatInTab, offeredSeat, takeSeat } from "@/lib/seat";
import { play } from "@/lib/sound";
import { useWakeLock } from "@/lib/wake-lock";
import { Connection } from "@/components/Connection";
import type { Door, Look, PlayerView } from "@/lib/types";

const TAKEN = "Someone already has that name.";

export default function PlayPage() {
  const t = useT();
  const { pin } = useParams<{ pin: string }>();
  const [refused, setRefused] = useState<string | null>(null);
  const [playerId, setPlayerId] = useState<string | null | undefined>(undefined);
  /** Someone else's seat, for a phone that already plays along. */
  const [offer, setOffer] = useState<string | null>(null);
  const move = useCallback((offered: string) => {
    const own = seatInTab(pin);
    setOffer(null);
    setRefused(null);
    return moveSeat(pin, offered).then((id) => {
      takeSeat(pin, id);
      setPlayerId(id);
      // Left behind, everyone would wait for an answer that never comes.
      if (own) removePlayer(pin, own).catch(() => {});
    }, (e: Error) => {
      setRefused(e.message);
      setPlayerId(own);
    });
  }, [pin]);
  useEffect(() => {
    const arrive = () => {
      const offered = offeredSeat();
      const own = seatInTab(pin);
      if (offered && !own) return void move(offered);
      setOffer(offered);
      setPlayerId(own);
    };
    arrive();
    window.addEventListener("hashchange", arrive);
    return () => window.removeEventListener("hashchange", arrive);
  }, [pin, move]);
  const door = useDoor(pin);
  const view = usePlayerGame(pin, playerId ?? null);

  const sit = (id: string | null) => {
    if (id) takeSeat(pin, id);
    else leaveSeat(pin);
    setPlayerId(id);
  };

  if (door === undefined || playerId === undefined) return null;
  if (door === null)
    return <Notice title={t("No game with that PIN")}><p className="mb-5">{t("Check the six digits on the big screen.")}</p><Link className="btn btn-main" href="/">{t("Try again")}</Link></Notice>;
  if (refused)
    return <Notice title={t("That did not work")}><div className="mb-5"><ErrorText>{refused}</ErrorText></div><button className="btn btn-main" onClick={() => setRefused(null)}>{playerId ? t("Back to my own seat") : t("Join as someone else")}</button></Notice>;
  if (!playerId) return <JoinForm key={pin} pin={pin} door={door} onJoined={sit} />;
  if (view === undefined) return null;
  if (offer)
    return (
      <Notice title={t("Take over the other seat?")}>
        {view && <p className="mb-5 break-words">{t("This phone already plays along as {name}. That otter then leaves the game.", { name: view.me.name })}</p>}
        <div className="flex flex-wrap justify-center gap-2">
          <button className="btn btn-main" onClick={() => void move(offer)}>{t("Take over")}</button>
          <button className="btn" onClick={() => setOffer(null)}>{view ? t("Stay {name}", { name: view.me.name }) : t("Cancel")}</button>
        </div>
      </Notice>
    );
  if (view === null)
    return <Notice title={t("You left the water")}><p className="mb-5">{t("You are no longer in this game.")}</p><button className="btn btn-main" onClick={() => sit(null)}>{t("Join again")}</button></Notice>;
  return <Game view={view} playerId={playerId} onLeave={() => { sit(null); void removePlayer(pin, playerId).catch(() => {}); }} />;
}

function JoinForm({ pin, door, onJoined }: { pin: string; door: Door; onJoined: (id: string) => void }) {
  const t = useT();
  const message = useMessage();
  // Known from the start: filled in a moment later, it could replace what someone is typing.
  const [me] = useState(rememberedMe);
  const [own, setName] = useState(me?.name ?? "");
  const language = useLanguage();
  const [thrown, setThrown] = useState(() => randomName("", language));
  const name = door.dice ? thrown : own;
  const [look, setLook] = useState<Look>(() => me?.look ?? randomLook());
  const { run, error, busy } = useAction();
  const [earlier] = useState(() => lastSeat(pin));
  const before = usePlayerGame(pin, earlier);
  const join = async () => {
    let id: string | undefined;
    for (let named = name; !id; named = randomName(named, language))
      id = await joinGame(pin, { name: named, look }).catch((e: Error) => {
        // Nobody can help it that the dice threw a name twice.
        if (!door.dice || e.message !== TAKEN) throw e;
        return undefined;
      });
    rememberMe({ name: own.trim(), look });
    onJoined(id);
  };
  const cycle = (part: keyof Look, count: number) => setLook((l) => ({ ...l, [part]: (l[part] + 1) % count }));
  const back = earlier && before && (
        <button className="card flex items-center gap-4 border-2 border-gold text-left" onClick={() => onJoined(earlier)}>
          <Otter look={before.me.look} className="size-16 shrink-0" />
          <span className="min-w-0">
            <span className="block truncate text-xl font-bold">{t("Carry on as {name}", { name: before.me.name })}</span>
            <span className="text-mist">{t("Your seat and {n} shells are still here.", { n: before.me.score })}</span>
          </span>
        </button>
      );
  if (door.closed)
    return (
      <Notice title={message(door.closed === "over" ? "This game is over." : "The host has closed the door.")}>
        <div className="mx-auto grid max-w-md grid-cols-1 gap-3">
          {back}
          {door.nextPin && <Link className="btn btn-main" href={`/play/${door.nextPin}`}>{t("Join the next game")}</Link>}
          <Link className="btn" href="/">{t("Another PIN")}</Link>
        </div>
      </Notice>
    );
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 p-5">
      <p className="text-center text-mist"><T text="Game {pin}" pin={<span className="font-bold tracking-widest text-ink">{pin}</span>} /></p>
      {back}
      <Otter look={look} className="mx-auto size-40 max-w-full animate-bob" />
      <div className="grid grid-cols-3 gap-2">
        <button className="btn flex-col gap-0" aria-label={`${t("Fur")} ${look.body + 1}`} onClick={() => cycle("body", BODIES.length)}><span>{t("Fur")}</span><span className="h-2 w-8 rounded-full" style={{ background: BODIES[look.body] }} /></button>
        <button className="btn flex-col gap-0" onClick={() => cycle("eyes", EYES.length)}><span>{t("Eyes")}</span><span className="text-xs font-normal text-mist">{t(EYES[look.eyes]!)}</span></button>
        <button className="btn flex-col gap-0" onClick={() => cycle("hat", HATS.length)}><span>{t("Extra")}</span><span className="text-xs font-normal text-mist">{t(HATS[look.hat]!)}</span></button>
      </div>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); play("splash"); run(join); }}>
        <div className="flex gap-2">
          <input className="field min-w-0 flex-1 text-center text-2xl font-bold" aria-label={t("Your name")} placeholder={t("Your name")} autoComplete="nickname" value={name} readOnly={door.dice} onChange={(e) => setName(shortName(e.target.value))} />
          <button type="button" className="btn px-3 text-2xl" aria-label={t("Pick a name for me")} onClick={() => { play("tap"); (door.dice ? setThrown : setName)((now) => randomName(now, language)); }}>🎲</button>
        </div>
        <ErrorText>{error}</ErrorText>
        <button className="btn btn-main w-full text-xl" disabled={!name.trim() || busy}>{t("Take a seat")}</button>
      </form>
    </main>
  );
}

function Game({ view, playerId, onLeave }: { view: PlayerView; playerId: string; onLeave: () => void }) {
  const t = useT();
  const { phase, me, question, result } = view;
  /** A tie-breaker is for others. */
  const watching = !!question?.among && !question.among.includes(me.name) && phase !== "finished";
  const crown = wearsCrown(me.rank, me.team, view.teams) && (view.teams.length > 0 || me.score > 0);
  const language = useLanguage();
  // Nobody looks at it during a break, and a battery has to last all evening.
  useWakeLock(phase !== "finished" && !(phase === "reveal" && question?.minutes));
  const heard = useRef("");
  useEffect(() => {
    const key = `${phase}:${view.index}`;
    if (phase === "reveal" && result && !view.late && !watching && result.correct !== null && heard.current !== key)
      play(result.correct ? "right" : "wrong");
    heard.current = key;
  }, [phase, view.index, view.late, watching, result]);

  // What someone cannot see change has to be read out: the question, that the answer is in, the result.
  const main = useRef<HTMLElement>(null);
  const answered = view.myAnswer !== null;
  useEffect(() => {
    if (main.current!.contains(document.activeElement)) return;
    const title = main.current!.querySelector("h1");
    title?.setAttribute("tabindex", "-1");
    title?.focus({ preventScroll: true });
  }, [phase, view.index, answered]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col low:max-w-4xl">
      <Connection />
      {(phase === "lobby" || phase === "finished") && <NewVersion />}
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 low:py-1">
        <Otter look={me.look} className="size-11" />
        <span className="min-w-0 flex-1 basis-16 truncate text-lg font-bold">{me.name}</span>
        {me.team !== undefined && <Token index={me.team} className="size-8" />}
        {me.streak >= 2 && <span className="hidden shrink-0 rounded-full whitespace-nowrap min-[24rem]:inline bg-moss px-3 py-1 text-sm font-semibold">{t("{n} in a row", { n: me.streak })}</span>}
        <span className="shrink-0 rounded-full bg-paper px-3 py-1 font-bold whitespace-nowrap text-bark"><Counter value={me.score} /> 🐚</span>
      </header>
      <main ref={main} className="flex flex-1 flex-col px-4 pb-6 low:pb-1">
        {phase === "lobby" && (
          <Centre>
            <Otter look={me.look} className="mx-auto size-44 max-w-full animate-bob" />
            <h1 className="mt-5 text-3xl font-bold break-words">{t("You’re in, {name}", { name: me.name })}</h1>
            <p className="mt-2 text-lg text-mist">{t("Look for your otter on the big screen. {title} starts soon.", { title: view.title })}</p>
            {view.teamCount > 0 && <TeamPicker view={view} playerId={playerId} />}
            {view.nextPin && <><p className="mt-8 text-lg">{t("The host has opened another game.")}</p><NextGame key={view.nextPin} pin={view.nextPin} me={me} /></>}
            <button className="btn btn-quiet mt-8" onClick={onLeave}>{t("Leave the game")}</button>
          </Centre>
        )}
        {watching && (
          <Centre key={question.id}>
            <Otter look={me.look} className="mx-auto size-40 max-w-full animate-bob" />
            <h1 className="mt-5 text-2xl font-bold break-words">{t(view.apart ? "{names} settle it." : "{names} settle it. Look at the big screen.", { names: question.among!.join(" & ") })}</h1>
            {view.apart && phase === "question" && question.image && <img src={question.image} alt="" className="mx-auto mt-5 max-h-72 rounded-2xl" />}
          </Centre>
        )}
        {!watching && phase === "ready" && question && (
          <Centre key={question.id}>
            {view.number && <p className="text-mist">{t("Question {n} of {total}", view.number)}</p>}
            <h1 className="mt-3 text-3xl font-bold break-words">{question.prompt}</h1>
            {question.double && <p className="mt-4 text-xl font-bold text-gold">{t("Double shells")}</p>}
            <p className="mt-6 text-mist">{t(isTyped(question) ? "Get ready…" : "Options coming up…")}</p>
          </Centre>
        )}
        {!watching && phase === "question" && question && (view.myAnswer
          ? <Centre>
              <Reaction look={me.look} mood="thinking" />
              <h1 className="mt-4 text-3xl font-bold">{t("Answer’s in")}</h1>
              <p className="mt-2 text-lg text-mist">{view.myAnswer.bigHoot ? t("With a Big Splash. Brave.") : t("Now try to look calm.")}</p>
            </Centre>
          : <AnswerForm key={question.id} view={view} question={question} onAnswer={(input) => answerQuestion(view.pin, playerId, input)} />)}
        {phase === "reveal" && question?.type === "slide" && (
          <Slide key={question.id} slide={question}>
            {!view.apart && !question.image && !question.clip && !question.note && !question.minutes && <p className="mt-4 text-lg text-mist">{t("Have a look at the big screen.")}</p>}
            {question.minutes && <BreakClock endsAt={breakEnds(question, view.phaseStartedAt)!} className="mt-6 text-6xl" />}
          </Slide>
        )}
        {!watching && view.late && question?.type !== "slide" && (
          <Centre>
            <Otter look={me.look} className="mx-auto size-40 max-w-full animate-bob" />
            <h1 className="mt-5 text-3xl font-bold break-words">{t("You’re in, {name}", { name: me.name })}</h1>
            <p className="mt-2 text-lg text-mist">{t("This question was just over. You play along from here.")}</p>
          </Centre>
        )}
        {(phase === "reveal" || phase === "standings") && result && !view.late && !watching && <Result view={view} result={result} />}
        {phase === "finished" && (
          <Centre>
            {(view.together ? view.together.stars === 3 && me.score > 0 : crown) ? <Reaction look={me.look} mood="winner" className="size-40" /> : <Otter look={me.look} className="mx-auto size-40 max-w-full animate-bob" />}
            {view.together
              ? <><p className="mt-4 text-xl text-mist">{t("All together")}</p><h1 className="text-4xl font-extrabold">{view.together.asked > 0 ? t("{right} of {asked} right", view.together) : t("That was it")}</h1>{view.together.asked > 0 && <Stars n={view.together.stars} className="mt-3 text-5xl" />}</>
              : me.rank === 1 && me.score === 0
                // Then nobody has a shell, and first is no place.
                ? <h1 className="mt-4 text-4xl font-extrabold">{t("That was it")}</h1>
                : <><p className="mt-4 text-xl text-mist">{t("You finished")}</p><h1 className="text-6xl font-extrabold text-gold">{ordinal(me.rank, language)}</h1></>}
            {(me.rank > 1 || me.score > 0) && <p className="mt-3 text-lg">{t(me.correctCount === 1 ? "{score} shells and {right} right answer, among {otters}." : "{score} shells and {right} right answers, among {otters}.", {
              score: me.score, right: me.correctCount, otters: t(view.playerCount === 1 ? "{n} otter" : "{n} otters", { n: view.playerCount }),
            })}</p>}
            <TeamLine view={view} />
            <Opinion pin={view.pin} playerId={playerId} />
            {view.nextPin
              ? <div className="mt-8"><NextGame key={view.nextPin} pin={view.nextPin} me={me} /></div>
              : <p className="mt-6 text-mist">{t("Stay here for another round: the next game shows up by itself.")}</p>}
            {!view.together && me.score > 0 && (
              <div className="mt-4">
                <SharePicture
                  headline={t("I came {place} of {total}", { place: ordinal(me.rank, language), total: view.playerCount })} title={view.title}
                  best={[{ look: me.look, name: me.name, line: t("{n} shells", { n: me.score }), winner: crown }]}
                />
              </div>
            )}
            <Review pin={view.pin} playerId={playerId} />
            <Link className="btn btn-quiet mt-4" href="/">{t("Done")}</Link>
          </Centre>
        )}
        {cheerable(phase) && <CheerBar pin={view.pin} playerId={playerId} />}
      </main>
    </div>
  );
}

/** One tap instead of a new PIN, with the same name and otter. */
function NextGame({ pin, me }: { pin: string; me: PlayerView["me"] }) {
  const t = useT();
  const router = useRouter();
  const { run, error, busy } = useAction();
  const go = () => run(async () => {
    if (!seatInTab(pin)) takeSeat(pin, await joinGame(pin, { name: me.name, look: me.look, team: me.team }));
    router.push(`/play/${pin}`);
  });
  return (
    <div className="mt-4 animate-pop">
      <button className="btn btn-main min-h-14 w-full text-xl" disabled={busy} onClick={() => { play("splash"); go(); }}>{t("Join the next game")}</button>
      <ErrorText>{error}</ErrorText>
      {(error === TAKEN || error === "In this game the dice picks your name.") && <Link className="btn mt-2" href={`/play/${pin}`}>{t("Join with another name")}</Link>}
    </div>
  );
}

function TeamPicker({ view, playerId }: { view: PlayerView; playerId: string }) {
  const t = useT();
  const sizes = useTeamSizes(view.pin);
  const { run, error, busy } = useAction();
  return (
    <fieldset className="mt-6" disabled={busy}>
      <legend className="mx-auto mb-2 text-lg font-bold">{t("Your team")}</legend>
      <div className="grid gap-2 min-[18rem]:grid-cols-2">
        {Array.from({ length: view.teamCount }, (_, team) => (
          <button
            key={team} aria-pressed={view.me.team === team} onClick={() => run(() => pickTeam(view.pin, playerId, team))}
            className={`flex items-center gap-3 rounded-2xl p-3 text-left font-bold ${view.me.team === team ? "bg-paper text-bark" : "bg-moss"}`}
          >
            <Token index={team} />
            <span className="min-w-0 break-words">{t(TOKENS[team]!.name)}<span className="block text-sm font-normal">{t("{n} in", { n: sizes?.[team] ?? 0 })}</span></span>
          </button>
        ))}
      </div>
      <ErrorText>{error}</ErrorText>
    </fieldset>
  );
}

