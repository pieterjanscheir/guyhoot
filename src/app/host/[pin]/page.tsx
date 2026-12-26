"use client";
import { T, useLanguage, useT } from "@/lib/i18n";
import Link from "next/link";
import { useZoom } from "@/components/host/use-zoom";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Finale } from "@/components/host/Finale";
import { Cheers } from "@/components/host/Cheers";
import { Lobby } from "@/components/host/Lobby";
import { Icon } from "@/components/host/Icon";
import { RemoteControl } from "@/components/host/RemoteControl";
import { Room } from "@/components/host/Room";
import { Round } from "@/components/host/Round";
import { useReader } from "@/components/host/use-reader";
import { Standings } from "@/components/host/Standings";
import { nextStep, useNext } from "@/components/next-step";
import { NewVersion } from "@/components/NewVersion";
import { useSecondsLeft } from "@/components/BubbleTimer";
import { ThemeButton } from "@/components/ThemeButton";
import { namesOf } from "@/components/RecentGames";
import { Counts } from "@/components/Counts";
import { Scene } from "@/components/Scene";
import { ConfirmButton, ErrorText, Logo, Notice, useAction } from "@/components/ui";
import { advanceGame, breakTie, endGame, extendQuestion, serverNow, setAuto, setCounts, tickGame, useHostGame } from "@/lib/backend";
import { useBots } from "@/lib/bots";
import { breakEnds, GRACE_MS, isScored, numbering, tied } from "@/lib/engine";
import { play, useMusic, useMuted, useWantsMusic, useWantsReader } from "@/lib/sound";
import { announce, canSpeak } from "@/lib/speech";
import { useWakeLock } from "@/lib/wake-lock";
import { Connection } from "@/components/Connection";
import type { Game } from "@/lib/types";

export default function HostPage() {
  const t = useT();
  const { pin } = useParams<{ pin: string }>();
  const game = useHostGame(pin);
  if (game === undefined) return null;
  if (game === null)
    return <Notice title={t("This game is gone")}><Link className="btn btn-main" href="/library">{t("Back to your quizzes")}</Link></Notice>;
  return <Host game={game} />;
}

function Countdown({ endsAt }: { endsAt: number }) {
  return <span className="min-w-5 text-right tabular-nums opacity-70" aria-hidden>{useSecondsLeft(endsAt)}</span>;
}

/** Has its own guard, so it never swallows the click that moves the game on. */
function MoreTime({ pin, index, rest }: { pin: string; index: number; rest: boolean }) {
  const t = useT();
  const { run, error, busy } = useAction();
  return (
    <>
      <button className="btn btn-quiet" title={rest ? undefined : t("Give everyone 10 seconds more")} disabled={busy} onClick={() => run(() => extendQuestion(pin, index))}>{rest ? t("+1 minute") : t("+10 seconds")}</button>
      <ErrorText>{error}</ErrorText>
    </>
  );
}

/** After a click with the mouse, space must move the game on and not press the same button again. */
function letGo(e: MouseEvent) {
  if (e.detail > 0) (e.target as HTMLElement).closest("button")?.blur();
}

/** Hidden where the browser cannot do it, such as on an iPhone. */
function FullScreen() {
  const t = useT();
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    const look = () => setOn(document.fullscreenEnabled ? document.fullscreenElement !== null : null);
    look();
    document.addEventListener("fullscreenchange", look);
    return () => document.removeEventListener("fullscreenchange", look);
  }, []);
  if (on === null) return null;
  const toggle = () => void (on ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
  return <Icon name={t("Full screen")} on={on} onClick={toggle}>⛶</Icon>;
}

function Host({ game }: { game: Game }) {
  const t = useT();
  const { pin, phase, index, phaseEndsAt } = game;
  const question = game.quiz.questions[index];
  const slide = question?.type === "slide";
  const rest = phase === "reveal" ? breakEnds(question ?? null, game.phaseStartedAt) : null;
  const action = useAction();
  const { run, queue, error, busy } = action;
  const [muted, toggleMuted] = useMuted();
  const [music, toggleMusic] = useWantsMusic();
  useMusic(!music ? null : phase === "lobby" || (rest !== null && !question?.clip) ? "waiting" : phase === "question" && !question?.clip ? "thinking" : null);
  const [reader, toggleReader] = useWantsReader();
  const language = useLanguage();
  const voiceWaits = useReader(game, reader && !muted, language);
  useBots(game);
  useWakeLock(phase !== "finished");

  const advance = useCallback(() => (phase === "lobby" ? queue : run)(() => advanceGame(pin, { phase, index })), [run, queue, pin, phase, index]);
  const { next, held } = useNext(`${phase}:${index}`, advance);

  // The host screen keeps time locally. On Convex the server does, and tickGame does nothing.
  useEffect(() => {
    if (phaseEndsAt === null) return;
    const due = phaseEndsAt + (phase === "question" ? GRACE_MS : 0);
    // Looks at the clock each time: one long wait would stop while a laptop sleeps.
    const timer = setInterval(() => {
      if (serverNow() >= due) void tickGame(pin).catch(() => {});
    }, 100);
    return () => clearInterval(timer);
  }, [pin, phase, phaseEndsAt]);

  useEffect(() => {
    if (phase === "ready") play("splash");
    if (phase === "reveal") play(slide ? "splash" : "right");
    if (phase === "finished") play("finale");
    if (phase !== "question" || phaseEndsAt === null) return;
    const ticks = [5, 4, 3, 2, 1].map((s) => {
      const wait = phaseEndsAt - s * 1000 - serverNow();
      return wait > 0 ? setTimeout(() => play("tick"), wait) : undefined;
    });
    return () => ticks.forEach(clearTimeout);
  }, [phase, index, phaseEndsAt, slide]);

  useZoom();
  // Calls everyone back from the kitchen.
  useEffect(() => {
    const wait = rest === null ? 0 : rest - serverNow();
    if (wait <= 0) return;
    const bell = setTimeout(() => play("right"), wait);
    return () => clearTimeout(bell);
  }, [rest]);

  const count = Object.keys(game.players).length;
  const known = useRef(count);
  useEffect(() => {
    if (phase === "lobby" && count > known.current) play("join");
    known.current = count;
  }, [count, phase]);

  useEffect(() => {
    window.addEventListener("click", letGo);
    return () => window.removeEventListener("click", letGo);
  }, []);

  // Space or the right arrow moves on, so a presentation clicker works too.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || phase === "finished" || document.querySelector("dialog[open]")) return;
      const target = e.target as HTMLElement;
      if (target.closest("input, select, textarea, audio")) return;
      if (target.closest("button, a, summary") && e.key === " ") return;
      if (![" ", "ArrowRight", "PageDown"].includes(e.key)) return;
      e.preventDefault();
      next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, phase]);

  const number = numbering(game.quiz.questions, index);
  const tie = tied(game);
  const label = phase === "lobby" ? null : nextStep({ phase, index, total: game.quiz.questions.length, scored: !!question && isScored({ type: question.type }) });

  return (
    <div data-host data-step={`${phase}:${index}`} className="mx-auto flex min-h-dvh max-w-7xl flex-col px-5 py-4 low:py-1">
      <Scene />
      <Cheers game={game} />
      <Connection />
      {(phase === "lobby" || phase === "finished") && <NewVersion />}
      <header className="flex flex-wrap items-center gap-2">
        <Logo />
        <span className="mx-auto truncate text-mist">
          {phase !== "lobby" && phase !== "finished" && (
            <T text={number ? "Question {n} of {total}, PIN {pin}" : "PIN {pin}"} n={number?.n} total={number?.total} pin={<Room game={game} />} />
          )}
        </span>
        {/* First, so nothing slides under a finger when it goes. */}
        {(phase === "question" || rest !== null) && <MoreTime pin={pin} index={index} rest={rest !== null} />}
        {phase === "reveal" && question && !question.among && isScored({ type: question.type }) && <Counts key={question.id} off={!!question.off} disabled={busy} onChange={(counts) => void run(() => setCounts(pin, question.id, counts))} />}
        {phase !== "finished" && (
          <button className="btn btn-quiet" aria-pressed={!!game.auto} title={t("Moves on by itself, so the host can play along")} onClick={() => queue(() => setAuto(pin, !game.auto))}>{game.auto ? t("Autopilot on") : t("Autopilot off")}</button>
        )}
        {phase !== "finished" && !muted && <Icon name={music ? t("Music on") : t("Music off")} on={music} onClick={toggleMusic}>🎵</Icon>}
        {phase !== "finished" && !muted && canSpeak() && <Icon name={reader ? t("Reading aloud") : t("Not reading aloud")} on={reader} onClick={() => { toggleReader(); if (!reader) announce(game, language); }}>🗣️</Icon>}
        {phase !== "finished" && <RemoteControl game={game} />}
        {phase === "lobby" && <ThemeButton small />}
        <FullScreen />
        <Icon name={muted ? t("Sound off") : t("Sound on")} on={!muted} onClick={toggleMuted}>{muted ? "🔇" : "🔊"}</Icon>
        {/* At the last answer the main button does the same. */}
        {phase !== "finished" && phase !== "lobby" && tie.length === 0 && (
          <ConfirmButton key={`${phase}:${index}`} className="btn-quiet" confirm={t("End it now?")} onConfirm={() => queue(() => endGame(pin))}>{t("End game")}</ConfirmButton>
        )}
        {tie.length > 0 && <button className="btn" disabled={busy} title={t("{names} share first place. The closest guess wins.", { names: namesOf(tie, t) })} onClick={() => run(() => breakTie(pin, t("How many bubbles do you see?")))}>{t("Tie-breaker")}</button>}
        {label && <button data-next aria-disabled={held || undefined} className="btn btn-main" onClick={next} disabled={busy}>{t(label)}{game.auto && (phase === "reveal" || phase === "standings") && phaseEndsAt !== null && rest === null && <Countdown endsAt={phaseEndsAt} />}</button>}
      </header>
      {voiceWaits && canSpeak() && <button className="btn btn-main mx-auto mt-3">{t("Tap to hear the voice")}</button>}
      <ErrorText>{error}</ErrorText>
      {phase === "lobby" && <Lobby game={game} onStart={next} action={action} />}
      {(phase === "ready" || phase === "question" || phase === "reveal") && <Round key={index} game={game} />}
      {phase === "standings" && <Standings game={game} />}
      {phase === "finished" && <Finale game={game} />}
    </div>
  );
}
