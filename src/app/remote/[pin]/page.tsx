"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Connection } from "@/components/Connection";
import { BreakClock, useSecondsLeft } from "@/components/BubbleTimer";
import { nextStep, useNext } from "@/components/next-step";
import { ConfirmButton, ErrorText, Notice, useAction } from "@/components/ui";
import { namesOf } from "@/components/RecentGames";
import { Accepted } from "@/components/Accepted";
import { PictureBoard } from "@/components/PictureBoard";
import { Counts } from "@/components/Counts";
import { acceptAnswer, advanceGame, breakTie, claimRemote, endGame, extendQuestion, playAgain, setAuto, setCounts, useRemoteGame, voteOn } from "@/lib/backend";
import { MAX_VOTE } from "@/lib/engine";
import { answerText, useLanguage, useMessage, useT } from "@/lib/i18n";
import { remoteKey } from "@/lib/seat";
import type { RemoteView } from "@/lib/types";
import { useWakeLock } from "@/lib/wake-lock";

/** The host's own phone: what comes, what is right, and the button that moves the game on. */
export default function RemotePage() {
  const t = useT();
  const message = useMessage();
  const { pin } = useParams<{ pin: string }>();
  const [claiming, setClaiming] = useState(true);
  const [refused, setRefused] = useState<string | null>(null);
  const view = useRemoteGame(pin);

  useEffect(() => {
    const claim = () => {
      const code = /^#([0-9a-f]{24})$/.exec(location.hash)?.[1];
      if (!code) return setClaiming(false);
      setRefused(null);
      claimRemote(pin, code)
        // Next keeps its own state there; without it the Back button breaks.
        .then(() => history.replaceState(history.state, "", location.pathname), (e: Error) => setRefused(e.message))
        .finally(() => setClaiming(false));
    };
    claim();
    // A new code, opened in the tab where the old one was refused.
    window.addEventListener("hashchange", claim);
    return () => window.removeEventListener("hashchange", claim);
  }, [pin]);

  if (view) return <Remote view={view} />;
  if (view === undefined || claiming) return null;
  return (
    <Notice title={t("This phone is not the remote control")}>
      <p className="mb-5">{refused ? message(refused) : t("Press 📱 on the big screen and scan the code there.")}</p>
      <Link className="btn btn-main" href="/">{t("Home")}</Link>
    </Notice>
  );
}

/** The words of a cloud, to make a poll of. This phone cannot tell which ones the big screen hides, so the host picks again. */
function Vote({ words, disabled, onVote }: { words: RemoteView["words"]; disabled: boolean; onVote: (words: string[]) => void }) {
  const t = useT();
  const [out, setOut] = useState<string[]>([]);
  const chosen = words.map((w) => w.key).filter((key) => !out.includes(key)).slice(0, MAX_VOTE);
  if (words.length < 2) return null;
  return (
    <section>
      <h2 className="font-bold">{t("Tap what should not be in the vote")}</h2>
      <ul className="mt-2 flex flex-wrap gap-2">
        {/* For one that goes out, the next comes in. */}
        {words.filter((w) => chosen.includes(w.key) || out.includes(w.key)).map((w) => (
          <li key={w.key} className="max-w-full">
            <button className={`btn !min-h-11 max-w-full !rounded-full !px-4 break-words ${chosen.includes(w.key) ? "" : "!bg-transparent text-mist line-through"}`} aria-pressed={chosen.includes(w.key)} onClick={() => setOut(out.includes(w.key) ? out.filter((key) => key !== w.key) : [...out, w.key])}>{w.text}{w.count > 1 && ` ×${w.count}`}</button>
          </li>
        ))}
      </ul>
      <button className="btn mt-3" disabled={disabled || chosen.length < 2} onClick={() => onVote(chosen)}>{t("Vote on these")}</button>
    </section>
  );
}

function Remote({ view }: { view: RemoteView }) {
  const t = useT();
  const language = useLanguage();
  const router = useRouter();
  const { run, error, busy } = useAction();
  const { pin, phase, index, total, question, nextPin } = view;
  const seconds = useSecondsLeft(phase === "question" ? view.phaseEndsAt : null);
  useWakeLock(phase !== "finished");
  useEffect(() => {
    if (nextPin && phase === "finished") router.replace(`/remote/${nextPin}`);
  }, [nextPin, phase, router]);

  const label = nextStep({ phase, index, total, scored: !!question?.scored });
  const { next, held } = useNext(`${phase}:${index}`, () => run(() => advanceGame(pin, { phase, index }, remoteKey())));
  return (
    <main data-step={`${phase}:${index}`} className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 p-5">
      <Connection />
      <header className="flex items-baseline justify-between gap-3 text-mist">
        <span className="min-w-0 truncate">{view.title}</span>
        {question && view.number && <span className="shrink-0 tabular-nums">{view.number.n} / {view.number.total}</span>}
      </header>

      {phase === "lobby" && (
        <p className="card text-xl">{t(view.players === 1 ? "{n} otter" : "{n} otters", { n: view.players })}. {view.players === 0 ? t("Start as soon as someone is in.") : t("Start when everyone is in.")}</p>
      )}
      {phase === "lobby" && nextPin && <Link className="btn" href={`/remote/${nextPin}`}>{t("Go to the other game")}</Link>}
      {/* Read out: whoever hosts without seeing hears each question, with its answer. */}
      <div aria-live="polite" className="contents">
      {phase === "finished" && <h1 className="card text-2xl font-bold">{t("That was it. The results are on the big screen.")}</h1>}
      {question && phase !== "finished" && (
        <section className="card">
          <h1 className="text-2xl font-bold break-words">{question.prompt || t("Empty question")}</h1>
          {question.answers.length > 0 && (
            <p className="mt-3 text-xl font-bold break-words text-gold">{question.answers.map((text) => answerText(language, question.type, text)).join(question.type === "order" ? " → " : ", ")}</p>
          )}
          {question.place && <div className="mt-3"><PictureBoard src={question.place.image} spot={question.place.spot} className="max-h-[30dvh]" /></div>}
          {question.cue && <p className="mt-3 rounded-xl bg-moss px-3 py-2 break-words">📝 {question.cue}</p>}
          {question.note && <p className="mt-3 break-words">{question.note}</p>}
        </section>
      )}
      </div>
      {view.breakEndsAt && <BreakClock endsAt={view.breakEndsAt} className="text-center text-5xl" />}
      {phase === "question" && question?.type !== "slide" && (
        <p className="flex justify-between text-lg"><span>{t("{n} of {total} answered", { n: view.answered, total: view.players })}</span><span className="font-bold tabular-nums">{t("{n} s", { n: seconds })}</span></p>
      )}
      {view.waitingFor.length > 0 && <p className="text-mist break-words">{t("Waiting for {names}", { names: view.waitingFor.join(" & ") })}</p>}
      {question && view.others.length > 0 && (
        <section>
          <h2 className="font-bold">{t("Other answers")}</h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {view.others.map((o) => (
              <li key={o.key} className="flex max-w-full items-center rounded-full bg-moss">
                <span className="min-w-0 py-1.5 pl-4 break-words">{o.text}{o.count > 1 && ` ×${o.count}`}</span>
                <ConfirmButton className="btn-quiet !min-h-11 !rounded-full !px-4" label={t("Count “{answer}” as right", { answer: o.text })} disabled={busy} confirm={t("Count as right?")} onConfirm={() => run(() => acceptAnswer(pin, question.id, o.text, false, remoteKey()))}>{t("Right?")}</ConfirmButton>
              </li>
            ))}
          </ul>
        </section>
      )}
      {question && <Vote key={question.id} words={view.words} disabled={busy} onVote={(words) => void run(() => voteOn(pin, question.id, words, remoteKey()))} />}
      {question && <Accepted answers={view.accepted} disabled={busy} onUndo={(text) => void run(() => acceptAnswer(pin, question.id, text, true, remoteKey()))} />}
      {phase === "reveal" && question?.scored && <div className="flex flex-wrap items-center gap-3">{question.off && <p role="status" className="font-bold text-gold">{t("This question does not count")}</p>}<Counts key={question.id} off={!!question.off} disabled={busy} onChange={(counts) => void run(() => setCounts(pin, question.id, counts, remoteKey()))} /></div>}
      {view.tied && view.tied.length > 0 && (
        <section>
          <p className="break-words">{t("{names} share first place. The closest guess wins.", { names: namesOf(view.tied, t) })}</p>
          <button className="btn mt-3" disabled={busy} onClick={() => run(() => breakTie(pin, t("How many bubbles do you see?"), remoteKey()))}>{t("Tie-breaker")}</button>
        </section>
      )}
      {view.upNext && <p className="break-words text-mist">{t("After this: {question}", { question: view.upNext })}</p>}

      <div className="sticky bottom-0 mt-auto space-y-3 bg-night pt-3 pb-2">
        <ErrorText>{error}</ErrorText>
        {phase !== "finished" && (
          <div className="flex justify-between gap-2">
            {phase === "question" || view.breakEndsAt
              ? <button key="more" className="btn" disabled={busy} onClick={() => run(() => extendQuestion(pin, index, remoteKey()))}>{view.breakEndsAt ? t("+1 minute") : t("+10 seconds")}</button>
              : <button key="auto" className="btn btn-quiet" aria-pressed={!!view.auto} disabled={busy} onClick={() => run(() => setAuto(pin, !view.auto, remoteKey()))}>{view.auto ? t("Autopilot on") : t("Autopilot off")}</button>}
            {phase !== "lobby" && <ConfirmButton className="btn-quiet" confirm={t("End it now?")} onConfirm={() => run(() => endGame(pin, remoteKey()))}>{t("End game")}</ConfirmButton>}
          </div>
        )}
        {phase === "finished" && <button className="btn btn-main min-h-24 w-full text-2xl" disabled={busy} onClick={() => run(async () => { await playAgain(pin, remoteKey()); })}>{t("Play again")}</button>}
        {label && <button data-next aria-disabled={held || undefined} className="btn btn-main min-h-24 w-full text-2xl" disabled={busy || (phase === "lobby" && view.players === 0)} onClick={next}>{t(label)}</button>}
      </div>
    </main>
  );
}
