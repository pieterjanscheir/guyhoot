import type { Question, Quiz } from "./types";

type Extra = Partial<Pick<Question, "seconds" | "double" | "note">>;
const opts = (texts: string[]) =>
  texts.map((text, i) => ({ id: String.fromCharCode(97 + i), text }));

const base = { seconds: 20, double: false, accepted: [], correct: [], options: [] };

const choice = (id: string, prompt: string, texts: string[], correct: string, extra: Extra = {}): Question =>
  ({ ...base, id, type: "choice", prompt, options: opts(texts), correct: correct.split(""), ...extra });
const bool = (id: string, prompt: string, answer: boolean, extra: Extra = {}): Question =>
  ({ ...base, id, type: "boolean", prompt, options: opts(["True", "False"]), correct: [answer ? "a" : "b"], ...extra });
const text = (id: string, prompt: string, accepted: string[], extra: Extra = {}): Question =>
  ({ ...base, id, type: "text", prompt, accepted, seconds: 30, ...extra });
const estimate = (id: string, prompt: string, target: number, unit: string, extra: Extra = {}): Question =>
  ({ ...base, id, type: "estimate", prompt, target, unit, seconds: 30, ...extra });
/** Texts in the right order. The ids give nothing away. */
const order = (id: string, prompt: string, texts: string[], extra: Extra = {}): Question =>
  ({ ...base, id, type: "order", prompt, options: texts.map((label, i) => ({ id: "dbface"[i]!, text: label })), seconds: 45, ...extra });
const cloud = (id: string, prompt: string, extra: Extra = {}): Question =>
  ({ ...base, id, type: "cloud", prompt, seconds: 30, ...extra });
const poll = (id: string, prompt: string, texts: string[], extra: Extra = {}): Question =>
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

/** Ready to add from the library. New libraries start with the three above. */
/** The ones written in Dutch. */
const inDutch = new Set(["ready-oudejaar", "ready-belgie"]);

/** Those in the language of the reader first. */
export const readyMadeFor = (language: "en" | "nl"): Quiz[] =>
  readyMadeQuizzes.toSorted((a, b) => Number(inDutch.has(b.id) === (language === "nl")) - Number(inDutch.has(a.id) === (language === "nl")));

export const readyMadeQuizzes: Quiz[] = [
  {
    id: "ready-christmas",
    title: "Christmas Eve quiz",
    description: "Carols, films and reindeer. Best played near a tree.",
    emoji: "🎄",
    updatedAt: 1,
    questions: [
      poll("c0", "Warm-up: when do you open the presents?", ["Christmas Eve", "Christmas morning", "Whenever nobody is looking"]),
      choice("c1", "In which country was \u201cSilent Night\u201d first sung?", ["Germany", "Austria", "Norway", "England"], "b", { note: "In Oberndorf, near Salzburg, on Christmas Eve 1818." }),
      bool("c2", "The words of \u201cJingle Bells\u201d never mention Christmas.", true, { note: "It came out in 1857 as \u201cOne Horse Open Sleigh\u201d." }),
      choice("c3", "In \u201cHome Alone\u201d, where does the family fly without Kevin?", ["London", "Rome", "Paris", "Miami"], "c"),
      choice("c4", "Which of these are Santa\u2019s reindeer?", ["Comet", "Cupid", "Bandit", "Vixen"], "abd", { seconds: 30, note: "Several answers were right this time." }),
      text("c5", "What is the first name of Scrooge in \u201cA Christmas Carol\u201d?", ["Ebenezer", "Ebeneezer", "Ebenezer Scrooge"]),
      bool("c6", "Rudolph the red-nosed reindeer was invented for a department store.", true, { note: "Montgomery Ward gave the story away as a booklet in 1939." }),
      choice("c7", "Which country sends London its Christmas tree for Trafalgar Square every year?", ["Sweden", "Canada", "Scotland", "Norway"], "d", { note: "A thank-you for British support in the Second World War, every year since 1947." }),
      estimate("c8", "Add up every gift in \u201cThe Twelve Days of Christmas\u201d. How many are there?", 364, "gifts", { note: "Almost one for each day of the year." }),
      order("c10", "Put these in order, oldest first.", ["\u201cSilent Night\u201d", "\u201cJingle Bells\u201d", "Rudolph the reindeer", "\u201cHome Alone\u201d"], { note: "1818, 1857, 1939 and 1990." }),
      choice("c9", "Where does the poinsettia, the red Christmas plant, come from?", ["Mexico", "Finland", "China", "South Africa"], "a", { double: true }),
      cloud("c11", "This Christmas in one word?"),
    ],
  },
  {
    id: "ready-oudejaar",
    title: "Oudejaarsquiz",
    description: "Voor het aftellen begint.",
    emoji: "🎆",
    updatedAt: 1,
    questions: [
      poll("o0", "Opwarming: hoe vier je oudejaar het liefst?", ["Met een groot feest", "Aan een lange tafel", "In de zetel", "Slapend"]),
      choice("o1", "Waar begint het nieuwe jaar het eerst?", ["Japan", "Kiribati", "Australië", "IJsland"], "b", { note: "Een deel van Kiribati loopt dertien uur voor op ons." }),
      bool("o2", "In Spanje eet men twaalf druiven bij de twaalf klokslagen van middernacht.", true, { note: "Eén per slag, voor geluk in elke maand." }),
      choice("o3", "Aan wie lezen Vlaamse kinderen vooral hun nieuwjaarsbrief voor?", ["De burgemeester", "De buren", "Hun meter en peter", "De bakker"], "c"),
      text("o4", "Naar welke paus is oudejaarsavond in het Duits genoemd?", ["Silvester", "Sylvester"], { note: "Paus Silvester de Eerste stierf op 31 december 335." }),
      estimate("o5", "Hoeveel seconden telt een dag?", 86400, "seconden"),
      bool("o6", "1 januari is altijd de eerste dag van het jaar geweest.", false, { note: "Het oudste Romeinse jaar begon in maart. Daarom zit er zeven in september." }),
      order("o7", "Waar wordt het het eerst middernacht? Zet ze op volgorde.", ["Sydney", "Tokio", "Brussel", "New York"], { double: true }),
      cloud("o8", "Het nieuwe jaar in één woord?"),
    ],
  },
  {
    id: "ready-belgie",
    title: "België, min of meer",
    description: "Wafels, rivieren en drie talen.",
    emoji: "🍟",
    updatedAt: 1,
    questions: [
      choice("n1", "Hoeveel officiële talen heeft België?", ["Eén", "Twee", "Drie", "Vier"], "c", { note: "Nederlands, Frans en Duits." }),
      choice("n2", "Welke rivier stroomt door Antwerpen?", ["De Schelde", "De Maas", "De Leie", "De Dijle"], "a"),
      bool("n3", "De saxofoon is uitgevonden door een Belg.", true, { note: "Adolphe Sax werd geboren in Dinant." }),
      text("n4", "In welke stad staat het Atomium?", ["Brussel", "Bruxelles", "Brussels"]),
      choice("n5", "In welk jaar riep België de onafhankelijkheid uit?", ["1789", "1815", "1830", "1848"], "c", { double: true }),
      estimate("n6", "Hoeveel treden telt de trap van het Belfort in Brugge?", 366, "treden"),
      order("n7", "Zet deze steden op volgorde, van noord naar zuid.", ["Antwerpen", "Brussel", "Namen", "Aarlen"]),
      choice("n8", "Wat is het hoogste punt van België?", ["De Kemmelberg", "Signaal van Botrange", "Baraque de Fraiture", "De Koppenberg"], "b", { note: "694 meter boven de zeespiegel." }),
    ],
  },
  ...sampleQuizzes,
];
