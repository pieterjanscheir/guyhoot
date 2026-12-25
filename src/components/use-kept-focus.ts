import { useEffect } from "react";

/** Whether the last thing touched was a key. `:focus-visible` stays true for a button that is then clicked. */
let keys = false;
export const byKeyboard = () => keys;

const lost = () => document.activeElement === null || document.activeElement === document.body;

/** Where to go on when the button itself is gone. Elsewhere the browser remembers where it was, and Tab goes on from there. */
function nearest(): HTMLElement | null {
  const dialog = document.querySelector("dialog[open]");
  if (dialog) return dialog.querySelector("button");
  return document.querySelector<HTMLElement>("[data-next]");
}

/**
 * A browser drops the focus when a button is switched off for a moment or goes away.
 * Whoever uses the keyboard then has to start at the top. After a mouse or a finger it
 * stays dropped: there the space bar must not press the last button again.
 */
export function useKeptFocus() {
  useEffect(() => {
    let held: HTMLElement | null = null;
    // Only buttons. The lobby lets go of a list on purpose, so that a clicker starts the game.
    const take = () => { held = keys ? document.activeElement!.closest<HTMLElement>("button") : null; };
    const key = (e: KeyboardEvent) => {
      keys = true;
      // While a button is switched off, a key must not make us forget it.
      if (!lost()) take();
      // The focus now stays on the button that moves the game on: held down, it would run through the questions.
      if (held && e.repeat && e.key === "Enter") e.preventDefault();
    };
    const point = () => { keys = false; held = null; };
    const leave = ({ target }: FocusEvent) => setTimeout(() => {
      // Still there and still working, so left on purpose.
      if (held === target && held?.isConnected && !held.matches(":disabled") && lost()) held = null;
    });
    const watch = new MutationObserver(() => {
      if (!held || !lost()) return;
      const to = held.isConnected ? held : nearest();
      if (to && !to.matches(":disabled")) to.focus({ preventScroll: to !== held });
    });
    document.addEventListener("keydown", key, true);
    document.addEventListener("pointerdown", point, true);
    document.addEventListener("focusin", take);
    document.addEventListener("focusout", leave);
    watch.observe(document.body, { subtree: true, childList: true, attributeFilter: ["disabled"] });
    return () => {
      document.removeEventListener("keydown", key, true);
      document.removeEventListener("pointerdown", point, true);
      document.removeEventListener("focusin", take);
      document.removeEventListener("focusout", leave);
      watch.disconnect();
    };
  }, []);
}
