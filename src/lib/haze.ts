/** Pixels of blur that hide nearly everything in a picture. */
const MOST = 48;

/** Blur after so many milliseconds. Sharp when 80% of the time is gone, so the slowest still see all of it. */
export function haze(passed: number, seconds: number): number {
  const left = 1 - Math.min(1, Math.max(0, passed / (seconds * 800)));
  // Slower towards the end: the last bit of blur is where people recognise things.
  return Math.round(MOST * left ** 2 * 10) / 10;
}
