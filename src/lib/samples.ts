import type { Question, Quiz } from "./types";

type Extra = Partial<Pick<Question, "seconds" | "double" | "note">>;
const opts = (texts: string[]) =>
  texts.map((text, i) => ({ id: String.fromCharCode(97 + i), text }));

const base = { seconds: 20, double: false, accepted: [], correct: [], options: [] };

export const choice = (id: string, prompt: string, texts: string[], correct: string, extra: Extra = {}): Question =>
  ({ ...base, id, type: "choice", prompt, options: opts(texts), correct: correct.split(""), ...extra });
export const bool = (id: string, prompt: string, answer: boolean, extra: Extra = {}): Question =>
  ({ ...base, id, type: "boolean", prompt, options: opts(["True", "False"]), correct: [answer ? "a" : "b"], ...extra });
export const text = (id: string, prompt: string, accepted: string[], extra: Extra = {}): Question =>
  ({ ...base, id, type: "text", prompt, accepted, seconds: 30, ...extra });
export const estimate = (id: string, prompt: string, target: number, unit: string, extra: Extra = {}): Question =>
  ({ ...base, id, type: "estimate", prompt, target, unit, seconds: 30, ...extra });
/** Texts in the right order. The ids give nothing away. */
export const order = (id: string, prompt: string, texts: string[], extra: Extra = {}): Question =>
  ({ ...base, id, type: "order", prompt, options: texts.map((label, i) => ({ id: "dbface"[i]!, text: label })), seconds: 45, ...extra });
export const cloud = (id: string, prompt: string, extra: Extra = {}): Question =>
  ({ ...base, id, type: "cloud", prompt, seconds: 30, ...extra });
export const poll = (id: string, prompt: string, texts: string[], extra: Extra = {}): Question =>
  ({ ...base, id, type: "poll", prompt, options: opts(texts), ...extra });

export const sampleQuizzes: Quiz[] = [
  {
    id: "sample-winter",
    title: "Winter night quiz",
    description: "Snow, stars and food for around the table.",
    emoji: "❄️",
    updatedAt: 3,
    questions: [
      poll("w0", "Warm-up: what belongs on a winter evening?", ["A board game", "A long walk", "A film", "A nap"]),
      choice("w1", "How many sides does a typical snow crystal have?", ["Five", "Six", "Eight", "Twelve"], "b", { note: "Water molecules freeze into a hexagonal lattice." }),
      bool("w2", "In the northern hemisphere, Earth is closest to the Sun in January.", true, { note: "Seasons come from the tilt of the axis, not the distance." }),
      choice("w3", "Which of these countries lie entirely in the southern hemisphere?", ["New Zealand", "Uruguay", "Egypt", "Lesotho"], "abd", { seconds: 30, note: "Several answers were right this time." }),
      text("w4", "Which spice, sold in sticks, comes from the bark of a tree?", ["Cinnamon", "Kaneel"]),
      estimate("w6", "How far is the Moon from Earth, on average?", 384400, "km", { note: "Thirty Earths would fit in between." }),
      choice("w5", "Which bird can turn its head about 270 degrees?", ["Robin", "Owl", "Swan", "Penguin"], "b", { double: true, note: "Fourteen neck vertebrae help. You have seven." }),
    ],
  },
  {
    id: "sample-belgium",
    title: "Belgium, more or less",
    description: "Waffles, rivers and three languages.",
    emoji: "🧇",
    updatedAt: 2,
    questions: [
      choice("b1", "How many official languages does Belgium have?", ["One", "Two", "Three", "Four"], "c", { note: "Dutch, French and German." }),
      choice("b2", "Which river flows through Antwerp?", ["Scheldt", "Meuse", "Lys", "Dyle"], "a"),
      bool("b3", "The saxophone was invented by a Belgian.", true, { note: "Adolphe Sax was born in Dinant." }),
      text("b4", "In which city would you find the Atomium?", ["Brussels", "Brussel", "Bruxelles"]),
      choice("b5", "In what year did Belgium declare independence?", ["1789", "1815", "1830", "1848"], "c", { double: true }),
      estimate("b7", "How many steps lead to the top of the Belfry of Bruges?", 366, "steps"),
      choice("b6", "What is the highest point in Belgium?", ["Kemmelberg", "Signal de Botrange", "Baraque de Fraiture", "Koppenberg"], "b", { note: "694 metres above sea level." }),
    ],
  },
  {
    id: "sample-web",
    title: "Things developers argue about",
    description: "A short one for the team.",
    emoji: "⌨️",
    updatedAt: 1,
    questions: [
      poll("d1", "Settle it: tabs or spaces?", ["Tabs", "Spaces", "Whatever the formatter does"]),
      choice("d2", "Which HTTP status code means \u201cI\u2019m a teapot\u201d?", ["204", "404", "418", "503"], "c"),
      bool("d3", "In JavaScript, typeof null is \u201cobject\u201d.", true, { note: "A very old bug that can no longer be fixed." }),
      text("d4", "What does the C in CSS stand for?", ["Cascading"]),
      choice("d5", "Which of these are primitive types in JavaScript?", ["symbol", "bigint", "array", "string"], "abd", { seconds: 30, double: true }),
    ],
  },
];
