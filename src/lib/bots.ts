"use client";
/** Practice otters, so one person can try a whole game alone. */
import { useEffect } from "react";
import { randomLook } from "@/components/Otter";
import { answerQuestion, joinGame } from "@/lib/backend";
import { currentQuestion, secondsFor } from "./engine";
import { currentLanguage } from "./i18n";
import { randomName } from "./names";
import { place, placeText } from "./spot";
import type { Game, Question } from "./types";

const NAMES = ["Wilma", "Otis", "Pip", "Juniper", "Bram", "Saffi", "Moss", "Tuur", "Clove", "Hazel", "Nox", "Fien"];

const WORDS = {
  en: { cloud: ["Cosy", "Splash", "Snacks", "Riverside", "Otters", "Fun"], wrong: "Shell?" },
  nl: { cloud: ["Gezellig", "Plons", "Hapjes", "Oever", "Otters", "Leuk"], wrong: "Schelp?" },
};

/** A name nobody has, compared the way `join` does. */
export function freeName(taken: string[]): string {
  const names = new Set(taken.map((n) => n.toLowerCase()));
  const preset = NAMES.find((n) => !names.has(n.toLowerCase()));
  if (preset) return preset;
  let n = NAMES.length + 1;
  while (names.has(`otter ${n}`)) n++;
  return `Otter ${n}`;
}

export async function addBot(game: Game) {
  const taken = Object.values(game.players).map((p) => p.name);
  let name = freeName(taken);
  // At most 100 of the 144 are taken.
  if (game.dice) do name = randomName("", currentLanguage()); while (taken.includes(name));
  await joinGame(game.pin, { name, look: randomLook(), bot: true });
}

function guess(q: Question): { choices: string[]; text: string } {
  const words = WORDS[currentLanguage()];
  const right = Math.random() < 0.6;
  if (q.type === "text") return { choices: [], text: right ? q.accepted[0]! : words.wrong };
  if (q.type === "cloud") return { choices: [], text: words.cloud[Math.floor(Math.random() * words.cloud.length)]! };
  if (q.type === "order") {
    const ids = q.options.map((o) => o.id);
    return { choices: right ? ids : ids.toReversed(), text: "" };
  }
  if (q.type === "pin") {
    const { x, y } = q.spot!;
    const off = right ? 0 : 60;
    return { choices: [], text: placeText(place((x + off) % 100, (y + off) % 100)) };
  }
  if (q.type === "estimate") {
    const spread = Math.abs(q.target ?? 0) * 0.5 || 10;
    return { choices: [], text: String(Math.round((q.target ?? 0) + (Math.random() * 2 - 1) * spread)) };
  }
  if (right && q.type !== "poll") return { choices: q.correct, text: "" };
  const any = q.options[Math.floor(Math.random() * q.options.length)]!;
  return { choices: [any.id], text: "" };
}

export function useBots(game: Game) {
  const { pin, phase, index } = game;
  useEffect(() => {
    const q = currentQuestion(game);
    if (phase !== "question" || !q) return;
    const timers = Object.values(game.players)
      .filter((p) => p.bot && (!q.among || q.among.includes(p.name)) && !game.answers[q.id]?.[p.id])
      .map((p) =>
        setTimeout(
          () =>
            void answerQuestion(pin, p.id, {
              questionId: q.id,
              ...guess(q),
              bigHoot: Math.random() < 0.12,
            }).catch(() => {}),
          1200 + Math.random() * Math.min(9000, secondsFor(game, q) * 700),
        ),
      );
    return () => timers.forEach(clearTimeout);
    // Only when a question opens; the snapshot at that moment is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin, phase, index]);
}
