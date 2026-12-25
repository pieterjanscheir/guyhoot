"use client";
import { serverNow, setCloses, useCloses } from "@/lib/backend";
import { useLanguage, useT } from "@/lib/i18n";
import { endOfDay } from "@/lib/scores";
import { ErrorText, useAction } from "./ui";

/** In days from today. Names stay for a month, so a list cannot be open for longer. */
const CHOICES = [0, 1, 2, 6, 13, 27];

function useDay(options: Intl.DateTimeFormatOptions = {}) {
  const locale = useLanguage() === "nl" ? "nl-BE" : "en-GB";
  return (at: number) => new Date(at).toLocaleString(locale, { weekday: "long", day: "numeric", month: "long", ...options });
}

/** For the owner: until when scores count. */
export function ChooseDeadline({ quizId, share }: { quizId: string; share: string }) {
  const t = useT();
  const day = useDay();
  const closes = useCloses(share);
  const { run, error, busy } = useAction();
  if (closes === undefined) return null;
  const days = CHOICES.map((n) => endOfDay(serverNow(), n));
  // An earlier choice stays in the list, also when it is over.
  const all = closes === null || days.includes(closes) ? days : [closes, ...days];
  return (
    <>
      <label className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold">{t("New scores count until the end of")}</span>
        <select className="field w-auto min-w-48 flex-1" disabled={busy} value={closes ?? ""} onChange={(e) => run(() => setCloses(quizId, Number(e.target.value) || null))}>
          <option value="">{t("No deadline")}</option>
          {all.map((at) => <option key={at} value={at}>{day(at)}</option>)}
        </select>
      </label>
      <ErrorText>{error}</ErrorText>
    </>
  );
}

/** For the players. Nothing when there is no deadline. */
export function Deadline({ share }: { share: string }) {
  const t = useT();
  // With the time: the end of the owner's day is another moment elsewhere.
  const moment = useDay({ hour: "2-digit", minute: "2-digit" });
  const closes = useCloses(share);
  if (!closes) return null;
  return <p className="mt-4 text-mist">{t(serverNow() < closes ? "Your score counts until {moment}." : "The list closed on {moment}. You can still practise.", { moment: moment(closes) })}</p>;
}
