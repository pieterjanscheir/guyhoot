"use client";
import { useMessage, useT } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import { useSecondsLeft } from "@/components/BubbleTimer";
import { ClipPlayer } from "@/components/ClipPlayer";
import { NumberInput } from "@/components/NumberInput";
import { PictureBoard } from "@/components/PictureBoard";
import { SlowPicture } from "@/components/SlowPicture";
import { Token } from "@/components/Token";
import { ErrorText, useAction } from "@/components/ui";
import { serverNow } from "@/lib/backend";
import { isScored, isTyped, MAX_WORD, optionForKey } from "@/lib/engine";
import { placeText, readPlace } from "@/lib/spot";
import { play } from "@/lib/sound";
import type { PlayerView } from "@/lib/types";

type Input = { questionId: string; choices: string[]; text: string; bigHoot: boolean };

/** The question on a phone. Gives its answer to `onAnswer`, so practising works without a server. */
export function AnswerForm({ view, question, onAnswer, solo = false }: {
  view: PlayerView;
  question: NonNullable<PlayerView["question"]>;
  onAnswer: (input: Input) => Promise<unknown>;
  solo?: boolean;
}) {
  const t = useT();
  const [picked, setPicked] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [bigHoot, setBigHoot] = useState(false);
  const message = useMessage();
  const typed = isTyped(question);
  const pictures = question.options.some((o) => o.image);
  /** Two next to each other: below a picture, or with many, there is little room on a phone. */
  const narrow = !pictures && (question.image ? question.options.length > 3 : question.options.length > 4 && question.options.every((o) => o.text.length <= 40));
  const order = question.type === "order";
  /** Several taps and then Send, instead of one tap. */
  const collect = question.multiple || order;
  const seconds = useSecondsLeft(view.phaseEndsAt);
  const { run, error, busy } = useAction();
  const send = (choices: string[]) => {
    play("tap");
    run(() => onAnswer({ questionId: question.id, choices, text, bigHoot }));
  };
  const tap = (id: string) => {
    if (!collect) return send([id]);
    setPicked(picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id]);
  };

  const ready = typed ? !!text.trim() : order ? picked.length === question.options.length : picked.length > 0;
  // What is ready when the time runs out goes along, a moment early so that it arrives. Without the Big Splash: nobody pressed Send.
  const last = useRef(() => {});
  useEffect(() => {
    last.current = () => {
      if (!collect && !typed || busy || !ready) return;
      void run(() => onAnswer({ questionId: question.id, choices: picked, text, bigHoot: false }).catch(() => {}));
    };
  });
  /** Seen before its end. Stays so when the host closes it early. */
  const running = useRef(false);
  useEffect(() => {
    if (view.phaseEndsAt === null) return;
    const at = view.phaseEndsAt - 150;
    // Looks again and again: just after a reload the clock of a phone can still be off, and then it is put right.
    const timer = setInterval(() => {
      if (serverNow() < at) running.current = true;
      else if (running.current) {
        clearInterval(timer);
        last.current();
      }
    }, 100);
    return () => clearInterval(timer);
  }, [view.phaseEndsAt]);

  // On a laptop the number keys answer too.
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keys.current = (e) => {
      // On a Belgian or French keyboard the digits need Shift, so look at the place of the key too.
      const digit = Number(e.key) || Number(/^(?:Digit|Numpad)(\d)$/.exec(e.code)?.[1]);
      const option = optionForKey(question.options, digit);
      if (typed || busy || !option || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      tap(option.id);
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <form aria-labelledby="question" className="flex flex-1 animate-rise flex-col gap-4 low:gap-2" onSubmit={(e) => { e.preventDefault(); send(picked); }}>
      {/* Stays in sight when the options need scrolling. */}
      {view.phaseEndsAt !== null && <div className="sticky top-2 z-10 -mb-4 flex h-0 justify-end"><span className={`h-fit rounded-full px-3 py-1 text-xl font-extrabold tabular-nums shadow-md ${seconds <= 5 ? "bg-bad text-bark" : "bg-moss"}`} role="timer" aria-label={t("{n} seconds left", { n: seconds })}>{seconds}</span></div>}
      <h1 id="question" className={`font-bold break-words hyphens-auto ${question.prompt.length > 120 ? "text-lg" : "text-2xl low:text-xl"}`}><span aria-hidden className="float-right h-9 w-16" />{question.prompt}</h1>
      {question.clip && <ClipPlayer src={question.clip} playing className="mx-auto" />}
      {question.image && question.type !== "pin" && (question.slow
        ? <SlowPicture src={question.image} startedAt={view.phaseStartedAt} seconds={question.seconds} clear={false} className="max-h-[26vh]" />
        : <img src={question.image} alt="" className="mx-auto max-h-[26vh] rounded-2xl object-contain" />)}
      {question.among && !view.apart && <p className="text-mist">{t("Have a look at the big screen.")}</p>}
      {question.multiple && <p className="text-mist">{t("Pick every right answer, then send.")}</p>}
      {question.type === "pin" && <p className="text-mist">{t("Tap the right spot on the picture, then send.")}</p>}
      {order && <p className="text-mist">{t("Tap them in the right order, first one first. Tap again to take one back.")}</p>}

      {question.type === "pin" ? (
        <PictureBoard src={question.image!} className="max-h-[58dvh] low:max-h-[42dvh]" picked={readPlace(text)} onPick={busy ? undefined : (at) => setText(placeText(at))} />
      ) : question.type === "estimate" ? (
        <div className="flex items-start gap-3 text-2xl font-bold">
          <NumberInput big unit={question.unit} label={t("Your estimate")} placeholder={t("Your guess")} onChange={(value) => setText(value === undefined ? "" : String(value))} />
          {question.unit && <span className="max-w-[40%] py-3.5 break-words">{question.unit}</span>}
        </div>
      ) : typed ? (
        <input className="field text-2xl font-bold" aria-label={t("Your answer")} placeholder={question.type === "cloud" ? t("A word or two") : t("Type your answer")} autoFocus autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={question.type === "cloud" ? MAX_WORD : 80} value={text} onChange={(e) => setText(e.target.value)} />
      ) : (
        <div className={pictures || narrow ? "grid flex-1 gap-3 min-[18rem]:grid-cols-2 low:gap-2" : "flex flex-1 flex-col gap-3 low:grid low:grid-cols-2 low:gap-2"}>
          {question.options.map((option, i) => {
            const on = picked.includes(option.id);
            return (
              <button
                key={option.id} type="button" disabled={busy} aria-pressed={collect ? on : undefined}
                onClick={() => tap(option.id)}
                className={`flex min-h-16 rounded-2xl p-3 font-bold low:min-h-12 low:py-1.5 transition active:scale-[.98] ${pictures ? "flex-wrap content-end items-end gap-2" : `flex-1 items-center text-left ${option.text.length > (narrow ? 20 : 50) ? "" : "min-[18rem]:max-h-32"} ${narrow ? "gap-2" : option.text.length > 60 ? "gap-3" : "gap-4 text-xl"}`} ${on ? "bg-amber text-bark" : "bg-paper text-bark"}`}
              >
                {option.image && <img src={option.image} alt={option.text ? "" : t("Picture {n}", { n: i + 1 })} className={`w-full object-contain ${question.options.length > 4 ? "h-[8dvh]" : "h-[15dvh]"}`} />}
                {/* In place of the sign: on the right the clock may cover it. */}
                {on && order
                  ? <span className={`grid shrink-0 place-items-center rounded-full bg-bark text-paper ${pictures || narrow ? "size-9" : "size-12"}`} aria-label={t("number {n}", { n: picked.indexOf(option.id) + 1 })}>{picked.indexOf(option.id) + 1}</span>
                  : (
                    <span className="relative shrink-0">
                      <Token index={i} className={pictures || narrow ? "size-9" : "size-12"} />
                      {/* On the sign, where it takes no room from the text. */}
                      {on && (pictures || narrow) && <span className="absolute inset-0 grid place-items-center rounded-full bg-bark text-xl text-paper" aria-hidden>✓</span>}
                    </span>
                  )}
                <span className={pictures ? "min-w-0 flex-1 self-center text-left break-words hyphens-auto" : "min-w-0 break-words hyphens-auto"}>{question.type === "boolean" ? message(option.text) : option.text}</span>
                {on && !order && !pictures && !narrow && <span className="ml-auto pr-2" aria-hidden>✓</span>}
              </button>
            );
          })}
        </div>
      )}
      {(collect || typed) && (
        // In its place from the start: one that comes up after the first tap gets the second one.
        <div className="sticky bottom-0 z-10 -mx-4 bg-night px-4 py-2 low:py-1">
          <button className="btn btn-main min-h-14 w-full low:min-h-11 text-xl shadow-md" disabled={busy || !ready}>{t("Send")}</button>
        </div>
      )}
      <ErrorText>{error}</ErrorText>
      {!solo && isScored(question) && !question.among && view.me.bigHootAvailable && (
        <button
          type="button" aria-pressed={bigHoot} onClick={() => { if (!bigHoot) play("splash"); setBigHoot(!bigHoot); }}
          className={`rounded-2xl border-2 px-4 py-3 text-left ${bigHoot ? "border-gold bg-amber/10" : "border-moss"}`}
        >
          <span className="font-bold">{bigHoot ? t("Big Splash is on") : t("Use your Big Splash")}</span>
          <span className="block text-sm text-mist">{collect ? t("Once per game, before you answer. All right doubles your shells, anything wrong costs 50.") : t("Once per game, before you answer. Right doubles your shells, wrong costs 50.")}</span>
        </button>
      )}
    </form>
  );
}
