import { ordinal, T, useAnswerText, useLanguage, useT } from "@/lib/i18n";
import { Reaction } from "@/components/Otter";
import { PictureBoard } from "@/components/PictureBoard";
import { TOKENS } from "@/components/Token";
import { amount, optionName } from "@/lib/engine";
import { readPlace } from "@/lib/spot";
import type { PlayerView } from "@/lib/types";

export function Centre({ children }: { children: React.ReactNode }) {
  return <div className="my-auto animate-rise text-center">{children}</div>;
}

export function TeamLine({ view }: { view: PlayerView }) {
  const t = useT();
  const language = useLanguage();
  const mine = view.teams.find((other) => other.team === view.me.team);
  if (!mine) return null;
  return <p className="mt-2 text-lg"><T text="Team {name} is {place} of {total} with {score}" name={t(TOKENS[mine.team]!.name)} place={<strong>{ordinal(mine.rank, language)}</strong>} total={view.teams.length} score={mine.score} /></p>;
}

/** `solo` leaves out everything about other players. */
export function Result({ view, result, solo = false }: { view: PlayerView; result: NonNullable<PlayerView["result"]>; solo?: boolean }) {
  const t = useT();
  const language = useLanguage();
  const poll = result.correct === null;
  const type = view.question?.type;
  const say = useAnswerText(type ?? "choice");
  const given = view.myAnswer;
  const mine = !given || !type || poll || type === "pin" || (result.correct && type !== "estimate") ? null
    : type === "estimate" ? say(amount(Number(given.text), view.question!.unit))
    : given.text || given.choices.map((id) => say(optionName(view.question!, view.question!.options.find((o) => o.id === id)!))).join(type === "order" ? " → " : ", ");
  return (
    <Centre>
      <div className="animate-pop"><Reaction look={view.me.look} mood={poll || (!result.correct && result.points > 0) ? "thinking" : result.correct ? "right" : "wrong"} /></div>
      <h1 id="result" className="mt-5 text-4xl font-extrabold">{result.off ? t("This question does not count") : poll && view.myAnswer ? (type === "cloud" ? t("Thanks for your word") : t("Thanks for voting")) : result.correct && type === "estimate" ? t("Close enough") : result.correct ? t("Spot on") : result.points > 0 ? t("Partly right") : view.myAnswer ? t("Not this time") : t("Time flew by")}</h1>
      {!poll && !solo && <p className="mt-2 text-2xl font-bold text-gold">{result.points > 0 ? "+" : ""}{t(result.points === 1 ? "{n} shell" : "{n} shells", { n: result.points })}</p>}
      {!poll && (!result.correct || type === "estimate") && result.answers.length > 0 && <p id="right-answer" className="mt-4 text-lg break-words">{type === "order" ? t("Right order") : t("Right answer")}: <strong>{result.answers.map(say).join(type === "order" ? " → " : ", ")}</strong></p>}
      {mine && <p className="mt-1 break-words text-mist">{t("You said: {answer}", { answer: mine })}</p>}
      {result.picture && <img src={result.picture} alt="" className="mx-auto mt-4 max-h-[26vh] rounded-2xl object-contain" />}
      {result.place && <div className="mt-4"><PictureBoard src={result.place.image} spot={result.place.spot} picked={view.myAnswer && readPlace(view.myAnswer.text)} className="max-h-[40dvh]" /></div>}
      {!poll && !result.correct && result.pictures.length > 0 && <div className="mt-3 flex flex-wrap justify-center gap-3">{result.pictures.map((src) => <img key={src} src={src} alt="" className="max-h-32 max-w-[45%] rounded-xl object-contain" />)}</div>}
      {result.note && <p className="mx-auto mt-4 max-w-sm text-mist">{result.note}</p>}
      {view.together && view.together.asked > 0 && <p className="mt-6 text-lg">{t("All together")}: <strong>{t("{right} of {asked} right", view.together)}</strong></p>}
      {!solo && !view.together && (view.me.rank > 1 || view.me.score > 0) && <p className="mt-6 text-lg"><T text="You are {place} of {total}" place={<strong>{ordinal(view.me.rank, language)}</strong>} total={view.playerCount} /></p>}
      {!solo && view.ahead && <p className="mt-1 text-mist">{t(view.ahead.gap === 1 ? "{gap} shell behind {name}" : "{gap} shells behind {name}", view.ahead)}</p>}
      <TeamLine view={view} />
    </Centre>
  );
}
