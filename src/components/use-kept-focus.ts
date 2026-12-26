import { useEffect } from "react";

/** Whether the last thing touched was a key. `:focus-visible` stays true for a button that is then clicked. */
let keys = false;
export const byKeyboard = () => keys;

/** What a key was last used on. Null after a mouse or a finger. */
let held: HTMLElement | null = null;

const lost = () => document.activeElement === null || document.activeElement === document.body;

/** What has the focus, or had it until it was switched off for a moment. */
export const focused = () => (lost() ? held : document.activeElement as HTMLElement | null);

const CONTROLS = "button, select";
const controls = (within: Element) => [...within.querySelectorAll<HTMLElement>(CONTROLS)].filter((el) => !el.matches("[data-next]"));
/** Without the numbers: "Remove option 3" does the same as "Remove option 4". */
const named = (el: Element) => (el.getAttribute("aria-label") ?? el.textContent).replace(/\d+/g, "");

/** Everything around a page: a button there has nothing to do with one that went away. */
const PAGE = "main, dialog, [data-host]";

/** Where a button stands in everything around it, from near to far, to find what takes its place. */
function places(el: HTMLElement): { around: Element; at: number }[] {
  const found = [];
  for (let around = el.parentElement; around && around !== document.body; around = around.parentElement) {
    found.push({ around, at: controls(around).indexOf(el) });
    // Not further, or it would go to a button of another page.
    if (around.matches(PAGE)) break;
  }
  return found;
}

/** Where the game is, on the screens that lead it. */
const step = () => document.querySelector<HTMLElement>("[data-step]")?.dataset.step;

/**
 * A browser drops the focus when a button is switched off for a moment or goes away.
 * Whoever uses the keyboard then has to start at the top. After a mouse or a finger it
 * stays dropped: there the space bar must not press the last button again.
 */
export function useKeptFocus() {
  useEffect(() => {
    let where: ReturnType<typeof places> = [];
    let name: string | null = null;
    let alike = false;
    let during: string | undefined;
    const take = () => {
      held = keys ? document.activeElement!.closest<HTMLElement>(CONTROLS) : null;
      where = held ? places(held) : [];
      name = held && named(held);
      alike = !!held?.closest("[data-alike]");
      during = step();
    };
    /** Where to go on when the button itself is gone. */
    const instead = (): HTMLElement | null => {
      const near = () => {
        for (const [i, { around, at }] of where.entries()) {
          if (!around.isConnected) continue;
          const all = controls(around).filter((el) => el.checkVisibility?.() ?? true);
          // Right beside it, or in a list where all do the same. Elsewhere only one that is called the same:
          // Enter again may not leave the game, or open another quiz.
          const beside = i === 0 && !around.matches(PAGE);
          const fits = beside ? all : all.filter((el) => (alike ? el.closest("[data-alike]") : named(el) === name));
          const far = (el: HTMLElement) => Math.abs(all.indexOf(el) - at);
          if (fits.length > 0) return fits.reduce((best, el) => (far(el) < far(best) ? el : best));
        }
        const page = where.at(-1)?.around;
        if (!page?.isConnected || !page.matches("main, dialog")) return null;
        // Nothing to press by accident, and Tab goes on from here.
        page.setAttribute("tabindex", "-1");
        return page as HTMLElement;
      };
      const dialog = document.querySelector("dialog[open]");
      if (dialog && !where.some(({ around }) => around === dialog)) return dialog.querySelector("button");
      // The game moved on: to the button that belongs to it now.
      if (!dialog && step() !== during) return document.querySelector<HTMLElement>("[data-next]") ?? near();
      return near();
    };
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
      const to = held.isConnected ? held : instead();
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
