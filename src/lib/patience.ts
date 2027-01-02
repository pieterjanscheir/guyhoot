/**
 * Tries again when a roomful does the same in one second and gets in each
 * other's way. Every try waits longer and at random, so they spread out.
 */
export async function patiently<T>(run: () => Promise<T>, temporary: (error: unknown) => boolean, tries = 8): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (!temporary(error) || attempt === tries) throw error;
      await new Promise((resolve) => setTimeout(resolve, Math.min(attempt, 4) * 600 * Math.random()));
    }
  }
}
