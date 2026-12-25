/** A place on a picture, in percent from the left and from the top. */
export type Place = { x: number; y: number };

/** The right place, with a radius in percent of the width. `ratio` is height divided by width. */
export type Spot = Place & { r: number; ratio: number };

export const MIN_SPOT = 4;
export const MAX_SPOT = 40;

const inside = (n: number) => Math.round(Math.min(100, Math.max(0, n)) * 10) / 10;

export const place = (x: number, y: number): Place => ({ x: inside(x), y: inside(y) });

/** Answers travel as text: "12.5 80". */
export const placeText = ({ x, y }: Place) => `${x} ${y}`;

export function readPlace(text: string): Place | null {
  const [, x, y] = /^(\d{1,3}(?:\.\d+)?) (\d{1,3}(?:\.\d+)?)$/.exec(text) ?? [];
  return x && y ? place(Number(x), Number(y)) : null;
}

export function hits(spot: Spot, at: Place): boolean {
  return Math.hypot(at.x - spot.x, (at.y - spot.y) * spot.ratio) <= spot.r;
}
