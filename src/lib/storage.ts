/**
 * What a browser remembers, for things nobody should lose a game over. Storage
 * can be full, or switched off by someone who blocks cookies, and then even
 * looking at it throws. What does not fit is remembered until the page closes.
 */
function forgiving(storage: () => Storage) {
  const memory = new Map<string, string>();
  return {
    getItem(key: string): string | null {
      try {
        return memory.get(key) ?? storage().getItem(key);
      } catch {
        return null;
      }
    },
    setItem(key: string, value: string) {
      try {
        storage().setItem(key, value);
        memory.delete(key);
      } catch {
        memory.set(key, value);
      }
    },
    removeItem(key: string) {
      memory.delete(key);
      try {
        storage().removeItem(key);
      } catch { /* Then there is nothing to remove. */ }
    },
  };
}

/** For all tabs, and next time. */
export const device = forgiving(() => localStorage);
/** For this tab. */
export const tab = forgiving(() => sessionStorage);

export function isBlocked(): boolean {
  try {
    localStorage.getItem("");
    return false;
  } catch {
    return true;
  }
}

/** Something under this key cannot be read, and is too dear to write over. */
export class Damaged extends Error {
  constructor(readonly key: string) {
    super("The quizzes in this browser are damaged.");
  }
}

/** Null for what is not there, and for what got damaged. */
export function parsed<T>(raw: string | null): T | null {
  try {
    return JSON.parse(raw ?? "null") as T | null;
  } catch {
    return null;
  }
}
