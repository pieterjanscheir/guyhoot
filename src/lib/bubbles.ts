import { hash } from "./hash";

const COLUMNS = 12;
const ROWS = 8;
const CELL = 100;
const COLOURS = ["#58b4bb", "#ffd66b", "#f6a5a0", "#bca8ee", "#9ad79a"];

/** A picture with 30 to 79 bubbles, none over another. The same seed always gives the same one, on a server too. */
export function bubbles(seed: string): { image: string; count: number } {
  const count = 30 + (hash(seed) % 50);
  const some = (what: string, n: number) => hash(`${seed}:${what}`) % n;
  const circles = Array.from({ length: COLUMNS * ROWS }, (_, cell) => ({ cell, at: hash(`${seed}/${cell}`) }))
    .sort((a, b) => a.at - b.at)
    .slice(0, count)
    .map(({ cell }) => {
      const r = 16 + some(`r${cell}`, 28);
      const room = CELL - 2 * r - 4;
      const x = (cell % COLUMNS) * CELL + r + 2 + some(`x${cell}`, room);
      const y = Math.floor(cell / COLUMNS) * CELL + r + 2 + some(`y${cell}`, room);
      return `<circle cx="${x}" cy="${y}" r="${r}" fill="${COLOURS[some(`c${cell}`, COLOURS.length)]}"/>`;
    });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${COLUMNS * CELL}" height="${ROWS * CELL}"><rect width="100%" height="100%" fill="#fff8ec"/>${circles.join("")}</svg>`;
  return { count, image: `data:image/svg+xml,${encodeURIComponent(svg)}` };
}
