import { useEffect, useRef, useState } from "react";
import type { Language } from "@/lib/i18n";
import { languageOf, say, spoken } from "@/lib/speech";
import type { Game } from "@/lib/types";

/** After a refresh a browser stays silent until someone touches the page. Not every browser can tell. */
const untouched = () => typeof navigator !== "undefined" && navigator.userActivation?.hasBeenActive === false;

/** Returns whether the voice waits for a tap. */
export function useReader(game: Game, on: boolean, otherwise: Language): boolean {
  const { phase, index } = game;
  const language = languageOf(game.quiz, otherwise);
  const [waiting, setWaiting] = useState(false);
  const wasOn = useRef(on);
  // A string, so an answer coming in does not start the reading again.
  const text = on ? spoken(game, language).join("\n") : "";
  /** What a tap should still make it say. */
  const missed = useRef<string | null>(null);
  useEffect(() => {
    const lines = text.split("\n").filter(Boolean);
    // The options wait until the question has been read, and everything waits for `announce`.
    // Anything else is about something new, or makes room for a sound clip.
    const after = on && ((phase === "question" && lines.length > 0) || !wasOn.current);
    wasOn.current = on;
    missed.current = on && untouched() ? text : null;
    setWaiting(missed.current !== null);
    if (missed.current === null) say(lines, language, after);
  }, [text, phase, index, on, language]);

  // An iPad only speaks after it has once been asked to during a tap, whatever tap that is.
  useEffect(() => {
    if (!on) return;
    const wake = () => {
      say(missed.current?.split("\n").filter(Boolean) ?? [" "], language, true);
      missed.current = null;
      setWaiting(false);
    };
    window.addEventListener("click", wake, { once: true });
    return () => window.removeEventListener("click", wake);
  }, [on, language]);
  useEffect(() => () => say([], "en", false), []);
  return waiting;
}
