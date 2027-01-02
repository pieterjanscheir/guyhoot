"use client";
import { useMessage, useT, type Text } from "@/lib/i18n";
import { compressImage } from "@/lib/download";
import { isScored } from "@/lib/engine";
import { newId } from "@/lib/ids";
import { switchType, MAX_ACCEPTED, MAX_OPTIONS, BREAKS, TIME_CHOICES } from "@/lib/quiz";
import { MAX_SPOT, MIN_SPOT } from "@/lib/spot";
import type { Question, QuestionType } from "@/lib/types";
import { useRef } from "react";
import { ClipInput } from "./ClipInput";
import { NumberInput } from "./NumberInput";
import { PictureBoard } from "./PictureBoard";
import { Token } from "./Token";
import { ConfirmButton, ErrorText, useAction } from "./ui";

const TYPES: { value: QuestionType; label: Text; hint: Text }[] = [
  { value: "choice", label: "Choice", hint: "Mark one or more right answers. With several, a part of them earns a part of the shells." },
  { value: "boolean", label: "True or false", hint: "Mark the right one." },
  { value: "text", label: "Typed answer", hint: "Capitals, accents and punctuation are ignored." },
  { value: "estimate", label: "Estimate", hint: "Everyone guesses a number. The closest third scores, the closest guess scores most." },
  { value: "poll", label: "Poll", hint: "No right answer, no shells. Good for warming up." },
  { value: "order", label: "Put in order", hint: "Write them in the right order, first one first. Players see them mixed." },
  { value: "cloud", label: "Word cloud", hint: "Everyone types a word or two. The more people type it, the bigger it gets. No shells." },
  { value: "pin", label: "On the picture", hint: "Add a picture and tap the right spot. Everyone taps on their phone; inside the circle is right." },
  { value: "slide", label: "Slide", hint: "Asks nothing. For a new round, some explanation or just a picture." },
];

export function QuestionEditor({ question: q, onChange, onPicture, onSameTime, toolbar }: {
  question: Question;
  onChange: (edit: (q: Question) => Question) => void;
  /** Told about every picture being shrunk, so hosting can wait for it. Rejects when that fails. */
  onPicture: (done: Promise<void>) => void;
  /** Gives every question the time of this one. Absent when they already have it. */
  onSameTime?: () => void;
  toolbar: React.ReactNode;
}) {
  const t = useT();
  const message = useMessage();
  const set = (patch: Partial<Question>) => onChange((now) => ({ ...now, ...patch }));
  // By id: the options may have changed while a picture was being shrunk.
  const setOptionPicture = (id: string, image: string | undefined) =>
    onChange((now) => ({ ...now, options: now.options.map((o) => (o.id === id ? { ...o, image } : o)) }));
  /** What was filled in for the other types, for who only wanted to look. */
  const earlier = useRef<Partial<Record<QuestionType, Question>>>({});
  const slide = q.type === "slide";
  const type = TYPES.find((one) => one.value === q.type)!;

  const toggle = (id: string) => {
    if (q.type === "boolean") return set({ correct: [id] });
    set({ correct: q.correct.includes(id) ? q.correct.filter((c) => c !== id) : [...q.correct, id] });
  };

  return (
    <div className="card space-y-5">
      {toolbar}
      <div role="group" aria-label={t("Question type")} className="flex flex-wrap gap-2">
        {TYPES.map((one) => (
          <button
            key={one.value} aria-pressed={one.value === q.type}
            className={`btn ${one.value === q.type ? "btn-main" : ""}`}
            onClick={() => onChange((now) => {
              earlier.current[now.type] = now;
              return switchType(now, one.value, earlier.current[one.value]);
            })}
          >{t(one.label)}</button>
        ))}
      </div>

      <label className="block">
        <span className="mb-1 block font-semibold">{slide ? t("Title") : t("Question")}</span>
        <textarea
          className="field text-xl font-semibold" rows={2} maxLength={240} value={q.prompt}
          placeholder={slide ? t("Round two") : t("What do you want to ask?")} onChange={(e) => set({ prompt: e.target.value })}
        />
      </label>

      <div className="flex flex-wrap items-center gap-3">
        {q.image && q.type !== "pin" && <img src={q.image} alt={t("Chosen for this question")} className="max-h-40 rounded-xl" />}
        <PictureButton className="btn" onPicture={onPicture} onPicked={(image) => set({ image, spot: undefined })}>{q.image ? t("Replace picture") : t("Add picture")}</PictureButton>
        {q.image && <button className="btn btn-quiet" onClick={() => set({ image: undefined, slow: undefined, spot: undefined })}>{t("Remove picture")}</button>}
        {q.image && !slide && q.type !== "pin" && (
          <label className="flex min-h-11 items-center gap-2 font-semibold">
            <input type="checkbox" className="size-5 accent-amber" checked={!!q.slow} onChange={(e) => set({ slow: e.target.checked || undefined })} />
            {t("Starts blurred, slowly gets sharp")}
          </label>
        )}
      </div>

      <ClipInput clip={q.clip} onChange={(clip) => set({ clip })} onBusy={onPicture} />

      {q.type === "pin" && q.image && (
        <div className="space-y-3">
          <PictureBoard
            src={q.image} spot={q.spot} className="max-h-[60vh]" picked={q.spot}
            onPick={(at, ratio) => set({ spot: { ...at, ratio, r: q.spot?.r ?? 10 } })}
          />
          {q.spot && (
            <label className="flex items-center gap-3 font-semibold">
              {t("Size of the circle")}
              <input type="range" className="min-w-0 flex-1 accent-amber" min={MIN_SPOT} max={MAX_SPOT} value={q.spot.r} onChange={(e) => set({ spot: { ...q.spot!, r: e.target.valueAsNumber } })} />
            </label>
          )}
        </div>
      )}
      {q.type === "cloud" || q.type === "pin" || slide ? <p className="text-mist">{t(type.hint)}</p> : <fieldset>
        <legend className="font-semibold">{q.type === "order" ? t("In the right order") : q.type === "text" ? t("Accepted answers") : q.type === "estimate" ? t("True value") : t("Options")}</legend>
        <p className="mb-3 text-mist">{t(type.hint)}</p>
        {q.type === "estimate" && (
          <div className="flex gap-2">
            <NumberInput label={t("True value")} unit={q.unit} placeholder="366" initial={q.target} onChange={(target) => set({ target })} />
            <input className="field min-w-0 flex-1 self-start" aria-label={t("Unit")} placeholder={t("Like km (optional)")} maxLength={20} value={q.unit ?? ""} onChange={(e) => set({ unit: e.target.value || undefined })} />
          </div>
        )}
        <div className="space-y-2">
          {q.type === "text"
            ? q.accepted.map((answer, i) => (
                <div key={i} className="flex gap-2">
                  <input
                    className="field" maxLength={80} value={answer} aria-label={t("Accepted answer {n}", { n: i + 1 })}
                    placeholder={i === 0 ? t("The answer shown on screen") : t("Another spelling")}
                    onChange={(e) => set({ accepted: q.accepted.with(i, e.target.value) })}
                  />
                  {q.accepted.length > 1 && (
                    <button className="btn btn-quiet" aria-label={t("Remove answer {n}", { n: i + 1 })} onClick={() => set({ accepted: q.accepted.toSpliced(i, 1) })}>{t("Remove")}</button>
                  )}
                </div>
              ))
            : q.options.map((option, i) => {
                const right = q.correct.includes(option.id);
                return (
                  <div key={option.id} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                    {q.type === "order" ? <span className="w-8 text-right text-xl font-bold text-gold">{i + 1}</span> : <Token index={i} className="size-10" />}
                    <input
                      className={`field min-w-0 flex-1 ${q.type === "boolean" ? "" : "basis-[calc(100%-3.5rem)] sm:basis-0"}`} maxLength={120} value={q.type === "boolean" ? message(option.text) : option.text} aria-label={t("Option {n}", { n: i + 1 })}
                      placeholder={t("Option {n}", { n: i + 1 })}
                      onChange={(e) => set({ options: q.options.with(i, { ...option, text: e.target.value }) })}
                    />
                    {(q.type === "choice" || q.type === "boolean") && (
                      <button
                        aria-pressed={right} onClick={() => toggle(option.id)}
                        className={`btn w-24 ${right ? "!bg-good !text-bark" : ""}`}
                      >{right ? t("✓ Right") : t("Wrong")}</button>
                    )}
                    {q.type !== "boolean" && (option.image ? (
                      <button className="shrink-0 rounded-xl" aria-label={t("Remove the picture of option {n}", { n: i + 1 })} onClick={() => setOptionPicture(option.id, undefined)}>
                        <span className="relative block"><img src={option.image} alt="" className="size-11 rounded-xl object-cover" /><span className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-bad text-xs font-bold text-bark" aria-hidden>✕</span></span>
                      </button>
                    ) : (
                      <PictureButton className="btn btn-quiet px-3" label={t("Picture for option {n}", { n: i + 1 })} longest={480} onPicture={onPicture} onPicked={(image) => setOptionPicture(option.id, image)}>🖼️</PictureButton>
                    ))}
                    {q.type !== "boolean" && q.options.length > 2 && (
                      <button
                        className="btn btn-quiet px-3" aria-label={t("Remove option {n}", { n: i + 1 })}
                        onClick={() => set({ options: q.options.toSpliced(i, 1), correct: q.correct.filter((c) => c !== option.id) })}
                      >✕</button>
                    )}
                  </div>
                );
              })}
        </div>
        {q.type !== "order" && q.options.some((o) => o.image) && <p className="mt-2 text-mist">{t("Leave the text next to a picture empty if it gives the answer away.")}</p>}
        {q.type === "text" && q.accepted.length < MAX_ACCEPTED && (
          <button className="btn mt-3" onClick={() => set({ accepted: [...q.accepted, ""] })}>{t("Add another spelling")}</button>
        )}
        {(q.type === "choice" || q.type === "poll" || q.type === "order") && q.options.length < MAX_OPTIONS && (
          <button className="btn mt-3" onClick={() => set({ options: [...q.options, { id: newId(), text: "" }] })}>{t("Add option")}</button>
        )}
        {q.type === "poll" && q.options.every((o) => !o.text.trim() && !o.image) && (
          <button className="btn btn-quiet mt-3" onClick={() => set({ options: [1, 2, 3, 4, 5].map((n) => ({ id: newId(), text: String(n) })) })}>{t("A score from 1 to 5")}</button>
        )}
      </fieldset>}

      {!slide && <div className="flex flex-wrap items-end gap-5">
        <label>
          <span className="mb-1 block font-semibold">{t("Time")}</span>
          <select className="field" value={q.seconds} onChange={(e) => set({ seconds: Number(e.target.value) })}>
            {TIME_CHOICES.map((s) => <option key={s} value={s}>{t("{n} seconds", { n: s })}</option>)}
          </select>
        </label>
        {onSameTime && <ConfirmButton className="btn-quiet" confirm={t("Change all of them?")} onConfirm={onSameTime}>{t("Same time for every question")}</ConfirmButton>}
        {isScored(q) && (
          <label className="flex min-h-11 items-center gap-2 font-semibold">
            <input type="checkbox" className="size-5 accent-amber" checked={q.double} onChange={(e) => set({ double: e.target.checked })} />
            {t("Double shells")}
          </label>
        )}
      </div>}

      {slide && (
        <label className="block w-fit">
          <span className="mb-1 block font-semibold">{t("A break with a clock")}</span>
          <select
            className="field" value={q.minutes ?? 0}
            onChange={(e) => {
              const minutes = Number(e.target.value) || undefined;
              onChange((now) => ({ ...now, minutes, prompt: now.prompt.trim() || !minutes ? now.prompt : t("Break") }));
            }}
          >
            <option value={0}>{t("No clock")}</option>
            {BREAKS.map((n) => <option key={n} value={n}>{t(n === 1 ? "{n} minute" : "{n} minutes", { n })}</option>)}
          </select>
        </label>
      )}

      <label className="block">
        <span className="mb-1 block font-semibold">{slide ? t("Text") : t("Did you know?")} <span className="font-normal text-mist">{slide ? t("(optional)") : t("(shown after the answer)")}</span></span>
        <textarea className="field" rows={2} maxLength={240} value={q.note ?? ""} onChange={(e) => set({ note: e.target.value || undefined })} />
      </label>

      <label className="block">
        <span className="mb-1 block font-semibold">{t("Note for yourself")} <span className="font-normal text-mist">{t("(only on the remote control)")}</span></span>
        <textarea className="field" rows={2} maxLength={240} value={q.cue ?? ""} onChange={(e) => set({ cue: e.target.value || undefined })} />
      </label>
    </div>
  );
}

/** Picks a picture from the device and shrinks it. */
function PictureButton({ className, label, longest, onPicked, onPicture, children }: {
  className: string;
  /** For when the button shows only a sign. */
  label?: string;
  longest?: number;
  onPicked: (image: string) => void;
  onPicture: (done: Promise<void>) => void;
  children: React.ReactNode;
}) {
  const t = useT();
  const { run, error, busy } = useAction();
  return (
    <>
      <label className={`${className} has-focus-visible:outline-3 has-focus-visible:outline-gold`}>
        {busy ? (label ? "…" : t("Shrinking…")) : children}
        <input
          type="file" accept="image/*" className="sr-only" disabled={busy} aria-label={label}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            const shrinking = compressImage(file, longest).then(onPicked);
            onPicture(shrinking);
            run(() => shrinking);
          }}
        />
      </label>
      <ErrorText>{error}</ErrorText>
    </>
  );
}
