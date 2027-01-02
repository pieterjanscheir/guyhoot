import { afterEach, expect, it, vi } from "vitest";
import * as e from "./engine";
import { readyMadeQuizzes } from "./ready-made";
import { announce, languageOf, pickVoice, say, spoken } from "./speech";
import type { Game, Phase, Question } from "./types";

const question = (extra: Partial<Question>) =>
  ({ id: "q", type: "choice", prompt: "Which bird?", options: [{ id: "a", text: "Owl" }, { id: "b", text: "Ant" }], correct: ["a"], accepted: [], seconds: 20, ...extra }) as Question;
const at = (phase: Phase, q: Question) => ({ pin: "123456", phase, index: 0, quiz: { id: "z", title: "Z", questions: [q] } }) as unknown as Game;

afterEach(() => vi.unstubAllGlobals());

it("hears the language of every ready-made quiz, whatever the buttons say", () => {
  for (const quiz of readyMadeQuizzes) expect([quiz.title, languageOf(quiz, "nl")]).toEqual([quiz.title, languageOf(quiz, "en")]);
  const all = readyMadeQuizzes.map((quiz) => languageOf(quiz, "en"));
  expect(new Set(all)).toEqual(new Set(["en", "nl"]));
  const short = (...prompts: string[]) => ({ title: "", questions: prompts.map((prompt) => question({ prompt })) });
  expect(languageOf(short("Koffie of thee?", "Kat of hond?"), "nl")).toBe("nl");
  expect(languageOf(short("Was Rubens Belg of Nederlander?", "Hoofdstad van Australië?"), "en")).toBe("nl");
  expect(languageOf({ title: "2 + 2", questions: [] }, "nl")).toBe("nl");
  // As many small words of each: no way to tell.
  expect([languageOf(short("the de"), "en"), languageOf(short("the de"), "nl")]).toEqual(["en", "nl"]);
  expect(languageOf(short("Koffie en", "de thee"), "en")).toBe("nl");
});

it("reads the question, then the options, then the answer", () => {
  const q = question({ note: "It hoots." });
  expect(spoken(at("lobby", q), "en")).toEqual([]);
  expect(spoken({ ...at("lobby", q), index: -1 }, "en")).toEqual([]);
  expect(spoken(at("reveal", question({ type: "slide", prompt: "Round two" })), "en")).toEqual(["Round two"]);
  expect(spoken(at("question", question({ options: [{ id: "a", text: "x 🖼️ 1" }, { id: "b", text: "🖼️ 2 x" }] })), "en")).toEqual(["x 🖼️ 1", "🖼️ 2 x"]);
  expect(spoken(at("ready", q), "en")).toEqual(["Which bird?"]);
  expect(spoken(at("question", q), "en")).toEqual(["Owl", "Ant"]);
  expect(spoken(at("reveal", q), "en")).toEqual(["Right answer: Owl", "It hoots."]);
  expect(spoken(at("standings", q), "en")).toEqual([]);
  // The options are on the screen, and the song should be heard.
  const song = question({ clip: "x" });
  expect(spoken(at("ready", song), "en")).toEqual(["Which bird?"]);
  expect(spoken(at("question", song), "en")).toEqual([]);
  expect(spoken(at("reveal", song), "en")).toEqual(["Right answer: Owl"]);
  expect(spoken(at("reveal", { ...song, type: "slide" }), "en")).toEqual([]);
});

it("does not give the answer away before the reveal", () => {
  for (const q of [question({ type: "text", options: [], accepted: ["Owl"] }), question({ type: "estimate", options: [], target: 7 })])
    for (const phase of ["ready", "question"] as const) expect(spoken(at(phase, q), "en").join()).not.toMatch(/Owl|7/);
  const order = question({ type: "order", options: ["one", "two", "three", "four"].map((text) => ({ id: text, text })) });
  expect(spoken(at("question", order), "en")).toEqual(e.shownOptions(order, "123456").map((o) => o.text));
});

it("reads slides once, polls without an answer, and true or false in the language of the quiz", () => {
  const slide = question({ type: "slide", options: [], note: "Get a drink." });
  expect(spoken(at("reveal", slide), "en")).toEqual(["Which bird?", "Get a drink."]);
  expect(spoken(at("ready", slide), "en")).toEqual([]);
  expect(spoken(at("reveal", question({ type: "poll", correct: [] })), "en")).toEqual([]);
  const yes = question({ type: "boolean", options: [{ id: "a", text: "True" }, { id: "b", text: "False" }] });
  expect(spoken(at("question", yes), "nl")).toEqual(["Waar", "Niet waar"]);
});

it("picks a voice that knows the language", () => {
  const voice = (lang: string, standard = false) => ({ lang, default: standard });
  expect(pickVoice([voice("en-US", true), voice("nl-NL"), voice("nl_BE")], "nl")?.lang).toBe("nl_BE");
  expect(pickVoice([voice("nl-BE"), voice("nl-NL", true)], "nl")?.lang).toBe("nl-NL");
  expect(pickVoice([voice("fr-FR", true), voice("en-AU")], "en")?.lang).toBe("en-AU");
  expect(pickVoice([voice("fr-FR", true)], "nl")).toBeUndefined();
});

it("stops what it was saying, unless this belongs to it", () => {
  const log: unknown[] = [];
  const belgian = { lang: "nl-BE", default: false };
  const speechSynthesis = { getVoices: () => [belgian], cancel: () => log.push("stop"), speak: (u: { text: string; lang: string; voice: unknown }) => log.push([u.text, u.lang, u.voice]) };
  vi.stubGlobal("window", { speechSynthesis });
  vi.stubGlobal("speechSynthesis", speechSynthesis);
  vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
  say(["Hoi"], "nl", false);
  say(["One", "Two"], "en", true);
  say([], "en", false);
  expect(log).toEqual(["stop", ["Hoi", "nl-BE", belgian], ["One", "en-GB", null], ["Two", "en-GB", null], "stop"]);
});

it("says which voice it is when switched on", () => {
  const speak = vi.fn<(u: unknown) => void>();
  const speechSynthesis = { getVoices: () => [], cancel: vi.fn<() => void>(), speak };
  vi.stubGlobal("window", { speechSynthesis });
  vi.stubGlobal("speechSynthesis", speechSynthesis);
  vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
  announce(at("lobby", question({ prompt: "Hoeveel vogels zijn het?" })), "en");
  expect(speak).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ text: "Leest voor", lang: "nl-BE" }));
});

it("does nothing on a device that cannot speak", () => {
  vi.stubGlobal("window", {});
  expect(() => say(["Hoi"], "nl", false)).not.toThrow();
});
