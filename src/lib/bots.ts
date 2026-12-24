"use client";
/** Practice owls, so one person can try a whole game alone. */
import { useEffect } from "react";
import { randomLook } from "@/components/Owl";
import { answerQuestion, joinGame } from "./backend";
import { currentQuestion } from "./engine";
import type { Game, Question } from "./types";

const NAMES = ["Wilma", "Otis", "Pip", "Juniper", "Bram", "Saffi", "Moss", "Tuur", "Clove", "Hazel", "Nox", "Fien"];

export async function addBot(game: Game) {
  const taken = new Set(Object.values(game.players).map((p) => p.name));
  const name = NAMES.find((n) => !taken.has(n)) ?? `Owl ${Object.keys(game.players).length + 1}`;
  await joinGame(game.pin, { name, look: randomLook(), bot: true });
}

function guess(q: Question): { choices: string[]; text: string } {
  const right = Math.random() < 0.6;
  if (q.type === "text") return { choices: [], text: right ? q.accepted[0]! : "Hoot?" };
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
      .filter((p) => p.bot && !game.answers[q.id]?.[p.id])
      .map((p) =>
        setTimeout(
          () =>
            void answerQuestion(pin, p.id, {
              questionId: q.id,
              ...guess(q),
              bigHoot: Math.random() < 0.12,
            }).catch(() => {}),
          1200 + Math.random() * Math.min(9000, q.seconds * 700),
        ),
      );
    return () => timers.forEach(clearTimeout);
    // Only when a question opens; the snapshot at that moment is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin, phase, index]);
}
