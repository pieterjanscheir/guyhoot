/** Quizzes the library offers. Apart from the samples, as only the library needs them. */
import { bool, choice, cloud, estimate, order, poll, sampleQuizzes, text } from "./samples";
import type { Quiz } from "./types";

/** The ones written in Dutch. */
const inDutch = new Set(["ready-otters-nl", "ready-oudejaar", "ready-belgie"]);

/** Those in the language of the reader first. */
export const readyMadeFor = (language: "en" | "nl"): Quiz[] =>
  readyMadeQuizzes.toSorted((a, b) => Number(inDutch.has(b.id) === (language === "nl")) - Number(inDutch.has(a.id) === (language === "nl")));

/** What a new library starts with. */
export const startQuizzes = (language: "en" | "nl"): Quiz[] =>
  language === "nl" ? readyMadeQuizzes.filter((q) => inDutch.has(q.id)) : sampleQuizzes;

export const readyMadeQuizzes: Quiz[] = [
  {
    id: "ready-otters",
    title: "Do you know your otters?",
    description: "The mascot asks about its family.",
    emoji: "🦦",
    updatedAt: 1,
    questions: [
      poll("t0", "Warm-up: what would you do all day as an otter?", ["Swim", "Eat", "Nap", "Slide down the bank"]),
      choice("t1", "What is a group of sea otters resting on the water called?", ["A pod", "A raft", "A school", "A fleet"], "b", { note: "They wrap themselves in kelp so they do not drift apart." }),
      bool("t2", "Sea otters have the densest fur of all mammals.", true, { note: "Up to about a million hairs on a stamp-sized piece of skin." }),
      text("t3", "What do you call a baby otter?", ["Pup", "A pup", "Otter pup"]),
      choice("t4", "Which of these animals are in the same family as the otter?", ["Badger", "Beaver", "Weasel", "Seal"], "ac", { seconds: 30, note: "Two answers were right. Beavers are rodents." }),
      choice("t5", "What does a sea otter use to crack open shells?", ["Its tail", "A stone", "Its ears", "A stick"], "b", { double: true }),
      cloud("t6", "Otters in one word?"),
    ],
  },
  {
    id: "ready-otters-nl",
    title: "Ken jij je otters?",
    description: "De mascotte vraagt naar de familie.",
    emoji: "🦦",
    updatedAt: 1,
    questions: [
      poll("u0", "Opwarming: wat zou jij als otter de hele dag doen?", ["Zwemmen", "Eten", "Slapen", "Van de oever glijden"]),
      bool("u1", "Zeeotters hebben de dichtste vacht van alle zoogdieren.", true, { note: "Tot ongeveer een miljoen haren op een stukje huid zo groot als een postzegel." }),
      choice("u2", "In welk jaar dook de otter weer op in Vlaanderen, in Willebroek?", ["1972", "1992", "2012", "2022"], "c", { note: "Een wildcamera filmde er een in Broek De Naeyer." }),
      choice("u3", "Welke dieren horen bij dezelfde familie als de otter?", ["De das", "De bever", "De wezel", "De zeehond"], "ac", { seconds: 30, note: "Twee antwoorden waren juist. De bever is een knaagdier." }),
      choice("u4", "Waarmee breekt een zeeotter schelpen open?", ["Met de staart", "Met een steen", "Met de oren", "Met een stok"], "b", { double: true }),
      bool("u5", "Zeeotters slapen op het water.", true, { note: "Ze wikkelen zich in zeewier, zodat ze niet wegdrijven." }),
      cloud("u6", "Otters in één woord?"),
    ],
  },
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
      text("o4", "Naar welke paus is oudejaarsavond in het Duits genoemd?", ["Silvester", "Sylvester", "Paus Silvester", "Sint-Silvester", "Silvester I", "Silvester de Eerste", "Paus Silvester de Eerste"], { note: "Paus Silvester de Eerste stierf op 31 december 335." }),
      estimate("o5", "Hoeveel seconden telt een dag?", 86400, "seconden"),
      bool("o6", "1 januari is altijd de eerste dag van het jaar geweest.", false, { note: "Het oudste Romeinse jaar begon in maart. Daarom zit er zeven in september." }),
      order("o7", "Waar is het als eerste middernacht? Zet ze op volgorde.", ["Sydney", "Tokio", "Brussel", "New York"], { double: true }),
      cloud("o8", "Het nieuwe jaar in één woord?"),
    ],
  },
  {
    id: "ready-newyear",
    title: "New Year\u2019s Eve quiz",
    description: "For the hours before the countdown.",
    emoji: "🥂",
    updatedAt: 1,
    questions: [
      poll("y0", "Warm-up: where would you rather be at midnight?", ["At a big party", "At a long table", "On the sofa", "Asleep"]),
      choice("y1", "Which of these countries reaches the new year first?", ["Japan", "New Zealand", "Kiribati", "Iceland"], "c", { note: "Part of Kiribati is fourteen hours ahead of London in winter." }),
      bool("y2", "In Spain, people eat twelve grapes at the twelve strokes of midnight.", true, { note: "One for each stroke, for luck in every month." }),
      choice("y3", "What comes down a pole on Times Square in New York at midnight?", ["A bell", "A star", "An apple", "A ball"], "d", { note: "Since the last night of 1907." }),
      text("y4", "Which Scottish poet gave the world \u201cAuld Lang Syne\u201d?", ["Robert Burns", "Burns", "Robbie Burns", "Rabbie Burns"], { note: "He wrote it down in 1788, partly from an old song." }),
      estimate("y5", "How many seconds are there in a day?", 86400, "seconds"),
      bool("y6", "1 January has always been the first day of the year.", false, { note: "The oldest Roman year began in March. That is why September has \u201cseven\u201d in it." }),
      order("y7", "Where is it midnight first? Put them in order.", ["Sydney", "Tokyo", "London", "New York"], { double: true }),
      cloud("y8", "The new year in one word?"),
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
