import { mixed } from "./engine";
import type { Option, Question } from "./types";

/** Fewer than this can be chance. */
const ENOUGH = 4;

/** "All of these" means something else in the middle, and years or amounts in order should stay so. */
const LAST = /^(all|none|both|neither|alle|allemaal|geen|beide)\b.*\b(these|those|above|them|of|deze|bovenstaande|die|drie|twee|van)\b/i;
const amounts = (options: Option[]) => options.map((o) => Number(o.text.replace(",", ".") || NaN));
const inOrder = (options: Option[]) => {
  const all = amounts(options);
  return all.every((n, i) => Number.isFinite(n) && (i === 0 || n > all[i - 1]!)) || all.every((n, i) => Number.isFinite(n) && (i === 0 || n < all[i - 1]!));
};
const mixable = (q: Question) => q.type === "choice" && q.correct.length === 1 && q.options.length > 1 && !inOrder(q.options);

/** Whether players could learn where the right answer is: nearly always in the same place, as many lists and assistants write it. */
export function predictable(questions: Question[]): boolean {
  const places = questions.filter(mixable).map((q) => q.options.findIndex((o) => q.correct.includes(o.id)));
  const most = Math.max(0, ...places.map((place) => places.filter((other) => other === place).length));
  return places.length >= ENOUGH && most >= places.length * 0.75;
}

/** The same questions, with the answers of each in another order. */
export function mixAnswers(questions: Question[], random: () => number): Question[] {
  const once = () => questions.map((q) => {
    if (!mixable(q)) return q;
    const last = q.options.filter((o) => LAST.test(o.text));
    return { ...q, options: [...mixed(q.options.filter((o) => !last.includes(o)), random), ...last] };
  });
  let result = once();
  // Chance can put them in one place again. Where all of them must stay last, it always does.
  for (let tries = 0; tries < 20 && predictable(result); tries++) result = once();
  return result;
}
