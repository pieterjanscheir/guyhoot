/** Details that a planted mistake could change without another test noticing. */
import { describe, expect, it } from "vitest";
import * as e from "./engine";
import type { Game, Question, Quiz } from "./types";

const look = { body: 0, eyes: 0, hat: 0 };
const options = ["a", "b", "c"].map((id) => ({ id, text: id.toUpperCase() }));
const ask = (id: string, extra: Partial<Question> = {}): Question =>
  ({ id, type: "choice", prompt: `Question ${id}`, seconds: 10, double: false, options, correct: ["a"], accepted: [], ...extra });
const quizOf = (...questions: Question[]): Quiz => ({ id: "q", title: "T", description: "", emoji: "x", updatedAt: 0, questions });
const seat = (quiz: Quiz, ...names: string[]) =>
  names.reduce((g, name, i) => e.join(g, { id: name, name, look }, i), e.createGame(quiz, "123456", 0));

type Say = { pick?: string | string[]; text?: string; ms?: number; hoot?: boolean };
/** Plays one question from start to result. Every question opens at a round moment. */
function round(g: Game, says: Record<string, Say>): Game {
  const began = (g.index + 1) * 100_000;
  let now = e.advance(g, began);
  now = e.advance(now, began);
  const q = e.currentQuestion(now)!;
  for (const [id, { pick = [], text = "", ms = 0, hoot = false }] of Object.entries(says).sort((a, b) => (a[1].ms ?? 0) - (b[1].ms ?? 0)))
    now = e.answer(now, id, { questionId: q.id, choices: [pick].flat(), text, bigHoot: hoot }, began + ms);
  return now.phase === "question" ? e.advance(now, began + 9000) : now;
}
/** To the standings, if there are any. */
const next = (g: Game) => (g.phase === "reveal" && e.isScored({ type: e.currentQuestion(g)!.type }) ? e.advance(g, 0) : g);
const play = (g: Game, ...rounds: Record<string, Say>[]) => rounds.reduce((now, says) => round(next(now), says), g);

describe("an answer that was right after all", () => {
  const typed = (id: string, extra: Partial<Question> = {}) => ask(id, { type: "text", options: [], correct: [], accepted: ["Oostende"], ...extra });
  const quiz = (accepted: string[]) => quizOf(typed("1"), typed("2", { accepted, double: true }), typed("3"));
  const seats = (accepted: string[]) => seat(quiz(accepted), "Ann", "Bo", "Cas", "Dee");
  const rounds: Record<string, Say>[] = [
    { Ann: { text: "oostende" }, Bo: { text: "Oostende", ms: 4000 }, Cas: { text: "?" } },
    { Ann: { text: "Ostend", ms: 2000 }, Bo: { text: "OSTEND!", ms: 3000, hoot: true }, Cas: { text: "Gent", hoot: true }, Dee: { text: "Oostende" } },
  ];
  const late = play(seats(["Oostende"]), ...rounds);
  it("puts everyone where they would have been", () => {
    const fixed = e.accept(late, "2", "Ostend");
    const plain = (g: Game) => JSON.parse(JSON.stringify(g, (key, value) => (key === "before" ? undefined : value)));
    expect(plain(fixed)).toEqual(plain(play(seats(["Oostende", "Ostend"]), ...rounds)));
    expect(fixed.players.Bo).toMatchObject({ streak: 2, bestStreak: 2, correctCount: 2 });
    expect(fixed.players.Cas).toBe(late.players.Cas);
    expect(e.report(fixed)[1]!.correct).toBe(3);
    expect(e.playerView(fixed, "Bo")!.result).toMatchObject({ correct: true });
    // And the game goes on from there.
    const last = { Ann: { text: "Oostende" }, Bo: { text: "no" } };
    expect(plain(play(fixed, last))).toEqual(plain(play(play(seats(["Oostende", "Ostend"]), ...rounds), last)));
  });
  it("can be taken back, and leaves no trace", () => {
    const fixed = e.accept(late, "2", "Ostend");
    expect(e.remoteView(fixed).accepted).toEqual([{ key: "ostend", text: "Ostend", count: 2 }]);
    expect(e.unaccept(fixed, "2", "ostend!")).toEqual(late);
    // One of two, and someone who left in between.
    const both = e.accept(fixed, "2", "Gent");
    expect(e.unaccept(both, "2", "Ostend")).toEqual(e.accept(late, "2", "Gent"));
    const { Ann: _, ...rest } = fixed.players;
    expect(e.unaccept({ ...fixed, players: rest }, "2", "Ostend").players.Bo).toEqual(late.players.Bo);
  });
  it("takes back nothing else", () => {
    const fixed = e.accept(late, "2", "Ostend");
    for (const [id, text] of [["2", "Oostende"], ["2", "Gent"], ["1", "Ostend"]] as const) expect(e.unaccept(fixed, id, text), text).toBe(fixed);
    const gone = e.advance(fixed, 0);
    expect(e.unaccept(gone, "2", "Ostend")).toBe(gone);
    expect(e.remoteView(gone).accepted).toEqual([]);
    const lobby = seats(["Oostende"]);
    expect(e.unaccept(lobby, "1", "")).toBe(lobby);
  });
  it("only counts what was given, for a typed question that is on the screen", () => {
    for (const [id, text] of [["2", "Oostende"], ["2", "Brugge"], ["1", "Ostend"], ["2", ""]] as const) expect(e.accept(late, id, text), text).toBe(late);
    expect(e.accept(e.advance(late, 0), "2", "Ostend").phase).toBe("standings");
    expect(e.accept(e.advance(late, 0), "2", "Ostend").players).toBe(late.players);
    const choice = play(seat(quizOf(ask("1")), "Ann"), { Ann: { pick: "b" } });
    expect(e.accept(choice, "1", "")).toBe(choice);
    const lobby = seats(["Oostende"]);
    expect(e.accept(lobby, "1", "")).toBe(lobby);
  });
  it("works for a game that started before this existed", () => {
    const old = { ...late, players: { ...late.players, Ann: { ...late.players.Ann!, streakBefore: undefined } } };
    expect(e.accept(old, "2", "Ostend").players.Ann!.streak).toBe(1);
  });
});

describe("awards", () => {
  const five = quizOf(ask("1"), ask("2"), ask("3"), ask("4"));
  it("go to the best, wherever they sit", () => {
    const g = play(seat(five, "Slow", "Streak", "Quick", "Loud"),
      { Slow: { pick: "a", ms: 8000 }, Streak: { pick: "a", ms: 5000 }, Quick: { pick: "a", ms: 1000 }, Loud: { pick: "a", ms: 3000, hoot: true } },
      { Slow: { pick: "a", ms: 8000, hoot: true }, Streak: { pick: "a", ms: 5000 }, Quick: { pick: "b" }, Loud: { pick: "b" } },
      { Slow: { pick: "b" }, Streak: { pick: "a", ms: 5000 }, Quick: { pick: "a", ms: 2000 }, Loud: { pick: "b" } });
    expect(e.awards(g).map((a) => [a.title, a.player.name, a.detail])).toEqual([
      ["On a roll", "Streak", "3 right in a row"],
      ["Quickest paws", "Quick", "1.5 s per right answer"],
      // Slow had one too, for 240.
      ["Biggest splash", "Loud", "270 shells from one Big Splash"],
    ]);
  });
  it("stay in the box when nobody earned them", () => {
    const g = play(seat(five, "Ann", "Bo"), { Ann: { pick: "a" }, Bo: { pick: "b", hoot: true } });
    expect(e.awards(g)).toEqual([]);
  });
});

describe("scores", () => {
  it("a double question counts twice, and a lost Big Hoot costs 50", () => {
    const g = play(seat(quizOf(ask("1", { double: true })), "Ann", "Bo"), { Ann: { pick: "a" }, Bo: { pick: "b", hoot: true } });
    expect(g.answers["1"]!.Ann!.points).toBe(300);
    // Nobody goes below zero, so what was taken is zero.
    expect(g.answers["1"]!.Bo!.points).toBe(0);
    const later = play(seat(quizOf(ask("1"), ask("2")), "Ann"), { Ann: { pick: "a" } }, { Ann: { pick: "b", hoot: true } });
    expect(later.answers["2"]!.Ann!.points).toBe(-50);
    expect(later.players.Ann!.score).toBe(100);
  });
  it("several right answers means all of them and nothing else", () => {
    const quiz = quizOf(ask("1", { correct: ["a", "b"] }));
    const g = play(seat(quiz, "All", "Some", "More", "Other"), { All: { pick: ["b", "a"] }, Some: { pick: ["a"] }, More: { pick: ["a", "b", "c"] }, Other: { pick: ["a", "c"] } });
    expect(Object.values(g.players).filter((p) => p.correctCount).map((p) => p.name)).toEqual(["All"]);
  });
  it("one choice means one, and unknown choices do not count", () => {
    const g = play(seat(quizOf(ask("1")), "Ann", "Bo"), { Ann: { pick: ["x", "b", "a"] } });
    expect(g.answers["1"]!.Ann!.choices).toEqual(["b"]);
    expect(e.playerView(g, "Bo")!.result).toMatchObject({ correct: false, points: 0 });
    expect(e.playerView(g, "Bo")!.myAnswer).toBeNull();
    expect(e.playerView(g, "Ann")!.myAnswer).toEqual({ choices: ["b"], text: "", bigHoot: false });
  });
});

it("typed answers forgive spelling signs, not other words", () => {
  const typed = (accepted: string, text: string) =>
    play(seat(quizOf(ask("1", { type: "text", options: [], correct: [], accepted: [accepted, "other"] })), "Ann"), { Ann: { text } }).players.Ann!.correctCount === 1;
  expect(typed("Café au lait", "  CAFE -- au   lait! ")).toBe(true);
  expect(typed("Café au lait", "cafe")).toBe(false);
  // Without a letter or digit only the exact sign counts.
  expect(typed(" ? ", "?")).toBe(true);
  expect(typed("?", "!")).toBe(false);
  expect(e.correctLabels(ask("1", { type: "text", accepted: ["one", "two"] }))).toEqual(["one"]);
});

it("large numbers are easy to read, and years stay years", () => {
  expect([e.amount(1234567), e.amount(-12345), e.amount(1989), e.amount(0.5, "m"), e.amount(12345.25)])
    .toEqual(["1\u202f234\u202f567", "-12\u202f345", "1989", "0.5 m", "12\u202f345.25"]);
  expect(e.correctLabels(ask("1", { type: "estimate", target: 366, unit: "steps" }))).toEqual(["366 steps"]);
});

describe("the ranking", () => {
  it("shares a place after a tie, earliest seat first", () => {
    const g = play(seat(quizOf(ask("1")), "Ann", "Bo", "Cy", "Di"), { Cy: { pick: "a" }, Bo: { pick: "a" }, Ann: { pick: "b" }, Di: { pick: "a", ms: 5000 } });
    expect(e.ranking(g).map((r) => [r.player.name, r.rank])).toEqual([["Bo", 1], ["Cy", 1], ["Di", 3], ["Ann", 4]]);
    expect(g.players.Ann!.previousRank).toBe(1);
  });
  it("tells a phone its place, and who is just above", () => {
    const names = ["A", "B", "C", "D"];
    const revealed = play(seat(quizOf(ask("1"), ask("2")), ...names), { D: { pick: "a" }, C: { pick: "a", ms: 5000 } });
    const view = (g: Game, id: string) => e.playerView(g, id)!;
    expect(names.map((id) => view(revealed, id).me.rank)).toEqual([3, 3, 2, 1]);
    expect(view(revealed, "A").ahead).toEqual({ name: "C", gap: 125 });
    expect(view(next(revealed), "C").ahead).toEqual({ name: "D", gap: 25 });
    expect(view(revealed, "D").ahead).toBeNull();
    // At the end the place says enough.
    expect(view(e.endGame(revealed, 0), "A")).toMatchObject({ ahead: null, me: { rank: 3 }, playerCount: 4 });
  });
  it("puts no secrets on the stage that all phones share", () => {
    const g = seat(quizOf(ask("1", { note: "Because" })), "secret-ann", "secret-bo");
    for (let now = g; now.phase !== "finished"; now = e.advance(now, 0)) {
      const stage = JSON.stringify(e.stageOf(now));
      expect(stage).not.toContain('"id":"secret');
      if (now.phase !== "reveal" && now.phase !== "standings") expect(stage, now.phase).not.toMatch(/Because|solution":\{|"correct"/);
    }
  });
});

describe("the report", () => {
  it("tells how many got it, and how fast", () => {
    let g = play(seat(quizOf(ask("1"), ask("2")), "Ann", "Bo"), { Ann: { pick: "a", ms: 2000 }, Bo: { pick: "b", ms: 4000 } });
    expect(e.report(g)).toEqual([{ question: g.quiz.questions[0], present: 2, answered: 2, correct: 1, averageMs: 3000 }]);
    g = e.join(g, { id: "Late", name: "Late", look }, 50_000);
    expect(e.report(play(g, {})).map((r) => [r.present, r.answered, r.averageMs])).toEqual([[2, 2, 3000], [3, 0, null]]);
  });
  it("names who won", () => {
    const g = play(seat(quizOf(ask("1")), "Ann", "Bo"), { Ann: { pick: "a" }, Bo: { pick: "b" } });
    expect(e.summary(g).winners).toEqual([]);
    expect(e.summary(e.endGame(g, 0))).toMatchObject({ winners: ["Ann"], winningTeams: [], players: 2 });
  });
});

describe("teams", () => {
  const quiz = quizOf(ask("1"), ask("2"));
  it("are dealt out by seat and ranked by their average", () => {
    let g = e.setTeams(seat(quiz, "Ann", "Bo", "Cy"), 2);
    expect(Object.values(g.players).map((p) => p.team)).toEqual([0, 1, 0]);
    g = play(g, { Bo: { pick: "a" }, Ann: { pick: "a" } });
    expect(e.teamRanking(g)).toMatchObject([{ team: 1, rank: 1, score: 150, players: 1 }, { team: 0, rank: 2, score: 75, players: 2 }]);
    expect(e.playerView(g, "Ann")!.teams).toEqual([]);
    expect(e.playerView(next(g), "Ann")!.teams).toHaveLength(2);
    expect(e.summary(g).winningTeams).toEqual([]);
    expect(e.summary(e.endGame(g, 0))).toMatchObject({ winners: [], winningTeams: [1] });
  });
  it("can be changed only in the lobby, to a team that exists", () => {
    const g = e.setTeams(seat(quiz, "Ann"), 2);
    expect(e.pickTeam(g, "Ann", 0)).toBe(g);
    expect(e.pickTeam(g, "Ann", 1).players.Ann!.team).toBe(1);
    for (const team of [-1, 2, 0.5]) expect(() => e.pickTeam(g, "Ann", team), String(team)).toThrow();
    expect(() => e.pickTeam(g, "Nobody", 1)).toThrow(/not in this game/);
    expect(() => e.pickTeam(seat(quiz, "Ann"), "Ann", 0)).toThrow();
    expect(() => e.setTeams(play(g, {}), 3)).toThrow(/fixed/);
    expect(e.teamRanking(seat(quiz, "Ann"))).toEqual([]);
  });
});

it("a name is tidied and cut", () => {
  const g = e.join(e.createGame(quizOf(ask("1")), "1", 0), { id: "x", name: "  A \n  very   long name that goes on  ", look }, 0);
  expect(g.players.x!.name).toBe("A very long name that goes on".slice(0, e.MAX_NAME));
  expect(g.players.x!.bot).toBe(false);
  expect(() => e.join(e.endGame(g, 0), { id: "y", name: "Bo", look }, 0)).toThrow(/over/);
});

it("autopilot leaves more time to read a fact", () => {
  const auto = (note?: string) => {
    const g = play(e.setAuto(seat(quizOf(ask("1", { note }), ask("2")), "Ann"), true, 0), { Ann: { pick: "a" } });
    return g.phaseEndsAt! - g.phaseStartedAt;
  };
  expect(auto("A fact")).toBeGreaterThan(auto());
  // Long enough to be read aloud.
  expect(auto("x".repeat(240)) - auto()).toBe(240 * 70);
  // Switched on halfway, it also starts the clock of the standings.
  const waiting = next(play(seat(quizOf(ask("1"), ask("2")), "Ann"), { Ann: { pick: "a" } }));
  expect(waiting).toMatchObject({ phase: "standings", phaseEndsAt: null });
  expect(e.setAuto(waiting, true, 5000).phaseEndsAt).toBeGreaterThan(5000);
});

it("shuffling mixes options too, but never true and false", () => {
  const g = e.shuffle(seat(quizOf(ask("p", { type: "poll" }), ask("1"), ask("2", { type: "boolean", options: options.slice(0, 2) }))), () => 0);
  expect(g.quiz.questions[0]!.id).toBe("p");
  expect(g.quiz.questions[0]!.options.map((o) => o.id)).not.toEqual(["a", "b", "c"]);
  expect(g.quiz.questions.find((q) => q.id === "2")!.options.map((o) => o.id)).toEqual(["a", "b"]);
  const polls = quizOf(ask("p", { type: "poll" }), ask("r", { type: "poll" }));
  expect(e.shuffle(seat(polls), () => 0).quiz.questions.map((q) => q.id)).toEqual(["p", "r"]);
});

it("names everything that is missing in a quiz", () => {
  const problems = (...questions: Question[]) => e.quizProblems(quizOf(...questions)).map((p) => p.message);
  expect(e.quizProblems({ ...quizOf(), title: " " })).toEqual([
    { questionId: null, message: "Give the quiz a title." },
    { questionId: null, message: "Add at least one question." },
  ]);
  expect(e.quizProblems(quizOf(ask("1"), ask("2", { prompt: " " })))).toEqual([{ questionId: "2", message: "Question 2: write the question." }]);
  expect(problems(ask("1", { type: "text", accepted: [" "] }))).toEqual(["Question 1: add an accepted answer."]);
  expect(problems(ask("1", { type: "estimate" }))).toEqual(["Question 1: fill in the true value."]);
  expect(problems(ask("1", { type: "estimate", target: Number.NaN }))).toEqual(["Question 1: fill in the true value."]);
  expect(problems(ask("1", { options: options.slice(0, 1) }))).toEqual(["Question 1: needs at least two options."]);
  expect(problems(ask("1", { options: [...options, { id: "d", text: " " }] }))).toEqual(["Question 1: fill in every option, or remove the empty ones."]);
  expect(problems(ask("1", { correct: [] }))).toEqual(["Question 1: mark a right answer."]);
  expect(problems(ask("1", { correct: [], type: "poll" }))).toEqual([]);
  expect(() => e.createGame(quizOf(ask("1", { correct: [] })), "1", 0)).toThrow(/mark a right answer/);
});

describe("games side by side", () => {
  const quiz = quizOf(ask("1"));
  const HOUR = 3_600_000;
  const at = (pin: string, now: number) => e.createGame(quiz, pin, now);
  it("the next one is the first opened after this one, that evening", () => {
    const now = at("1", 0);
    expect(e.preparedNext(now, [at("3", 2 * HOUR), at("2", HOUR), now], 3 * HOUR)).toBe("2");
    expect(e.preparedNext(now, [at("2", HOUR)], 100 * HOUR)).toBeUndefined();
  });
  it("players are left behind by a lobby and by a game that was played", () => {
    const lobby = at("1", 0);
    const played = e.endGame(play(seat(quiz, "Ann"), {}), 0);
    const running = play(seat(quiz, "Ann"), {});
    expect(e.leftBehind([lobby, played, { ...running, phaseStartedAt: 0 }, { ...played, index: -1 }], HOUR)).toEqual([lobby, played]);
    expect(e.leftBehind([lobby], 100 * HOUR)).toEqual([]);
  });
});

it("only a cloud has short answers, and teams show when there is time to look", () => {
  const long = "a very long answer that is longer than a cloud allows";
  const typed = play(seat(quizOf(ask("1", { type: "text", options: [], correct: [], accepted: [long] })), "Ann"), { Ann: { text: long } });
  expect(typed.players.Ann!.correctCount).toBe(1);
  const g = e.setTeams(seat(quizOf(ask("1")), "Ann", "Bo"), 2);
  expect(e.playerView(g, "Ann")!.teams).toHaveLength(2);
  expect(e.playerView(e.endGame(play(g, {}), 0), "Bo")).toMatchObject({ me: { rank: 1 }, teams: [{ team: 0 }, { team: 1 }] });
  expect(e.playerView(e.endGame(g, 0), "gone")).toBeNull();
});

it("an estimate is close within a tenth, a year within ten", () => {
  const solo = (target: number, text: string, unit?: string) => {
    const quiz = quizOf(ask("1", { type: "estimate", options: [], correct: [], target, unit }));
    return e.playerView(e.answer(e.practise(quiz, "1", 0), "me", { questionId: "1", choices: [], text, bigHoot: false }, 5), "me")!.result!.correct;
  };
  expect([solo(2000, "2150"), solo(2000, "2150", "m"), solo(2100, "2150"), solo(1000, "1050"), solo(5000, "5400"), solo(1500.5, "1600")])
    .toEqual([false, true, false, false, true, true]);
  expect([solo(0.1, "0.09", "m"), solo(0.1, "0.11", "m"), solo(0.1, "0.0899", "m")]).toEqual([true, true, false]);
});

it("an estimate is never a question for the revenge", () => {
  const g = play(seat(quizOf(ask("1", { type: "estimate", options: [], correct: [], target: 10 }), ask("2")), "Ann", "Bo", "Cy"), {}, {});
  expect(e.hardQuestions(e.endGame(g, 0)).map((q) => q.id)).toEqual(["2"]);
});

describe("looking back on a phone", () => {
  const bool = { ...ask("2"), type: "boolean" as const, options: [{ id: "t", text: "True" }, { id: "f", text: "False" }], correct: ["t"] };
  it("lists what one player answered, after the end", () => {
    const poll = { ...ask("3"), type: "poll" as const, correct: [] };
    let g = seat(quizOf(ask("1"), bool, poll, ask("4"), ask("5")), "Ann");
    const closed = (id: string, choices: string[], correct: boolean) => ({ [id]: { Ann: { choices, text: "", bigHoot: false, ms: 1, correct, points: 0 } } });
    g = { ...g, phase: "finished", index: 3, closedAt: [10, 20, 30, 40], answers: { ...closed("1", ["a"], true), ...closed("2", ["f"], false), ...closed("3", ["a"], false) } };
    expect(e.review(g, "Ann").map((l) => [l.prompt, l.type, l.given, l.correct])).toEqual([
      [ask("1").prompt, "choice", ask("1").options[0]!.text, true],
      [bool.prompt, "boolean", "False", false],
      [ask("4").prompt, "choice", null, false],
    ]);
    expect(e.review(g, "Ann")[1]!.answers).toEqual(["True"]);
    expect(e.review({ ...g, players: { Ann: { ...g.players.Ann!, joinedAt: 15 } } }, "Ann")).toHaveLength(2);
    expect(e.review({ ...g, phase: "standings" }, "Ann")).toEqual([]);
    expect(e.review(g, "Bo")).toEqual([]);
  });
  it("shows the pictures that were right, and the place to tap", () => {
    const pictures = { ...ask("1"), options: [{ id: "a", text: "", image: "A" }, { id: "b", text: "", image: "B" }, { id: "c", text: "words" }], correct: ["b", "c"] };
    const pin = { ...ask("2"), type: "pin" as const, options: [], image: "P", spot: { x: 1, y: 2, r: 3, ratio: 1 } };
    const g = { ...seat(quizOf(pictures, pin), "Ann"), phase: "finished" as const, index: 1, closedAt: [10, 20], answers: { 2: { Ann: { choices: [], text: "50,50", bigHoot: false, ms: 1, correct: false, points: 0 } } } };
    expect(e.review(g, "Ann").map((l) => [l.pictures, l.place, l.tapped])).toEqual([
      [["B"], undefined, undefined],
      [[], { image: "P", spot: pin.spot }, "50,50"],
    ]);
  });
  it("puts every kind of answer in words", () => {
    const a = (choices: string[], text = "", correct = false) => ({ choices, text, correct });
    const upper = (s: string) => s.toUpperCase();
    expect(e.inWords(bool, a(["f"]), upper)).toBe("FALSE");
    expect(e.inWords({ ...ask("1"), type: "pin" }, a([], "1,2", true), upper)).toBe("ON THE SPOT");
    expect(e.inWords({ ...ask("1"), type: "pin" }, a([], "1,2"))).toBe("Next to it");
    expect(e.inWords({ ...ask("1"), type: "text" }, a([], "owl"), upper)).toBe("owl");
    const list = [{ id: "x", text: "X" }, { id: "y", text: "Y" }];
    expect(e.inWords({ ...ask("1"), type: "order", options: list }, a(["y", "x"]), upper)).toBe("Y > X");
    expect(e.inWords({ ...ask("1"), type: "choice", options: list }, a(["y", "x"]), upper)).toBe("X / Y");
  });
});

it("keeps the sound clip off the phones, where its name could give the song away", () => {
  let g = seat(quizOf(ask("1", { clip: "https://x/secret-song" })), "Ann");
  for (let i = 0; i < 4; i++, g = e.advance(g, i * 1000)) expect(JSON.stringify(e.playerView(g, "Ann"))).not.toContain("secret-song");
});

describe("people who do not see the big screen", () => {
  const secret = { image: "https://x/picture", clip: "https://x/song", slow: true, note: "The end" };
  const quiz = quizOf(ask("1", secret), ask("2", { ...secret, type: "slide", options: [], correct: [] }));
  const seen = (g: Game) => {
    const { image, clip, slow, note } = e.playerView(g, "Ann")!.question ?? {};
    return [image, clip, slow, note];
  };
  it("get pictures and sounds on their phone, not a moment early", () => {
    let g = e.setApart(seat(quiz, "Ann"), true);
    const views = [seen(g)];
    while (g.phase !== "finished") views.push(seen((g = e.advance(g, 0))));
    const nothing = [undefined, undefined, undefined, undefined];
    // Lobby, ready, question, reveal, standings, then the slide with its text, and the end.
    expect(views).toEqual([nothing, nothing, [secret.image, secret.clip, true, undefined], nothing, nothing, [secret.image, secret.clip, true, "The end"], nothing]);
  });
  it("are a choice of the host, before the start", () => {
    const lobby = seat(quiz, "Ann");
    expect(e.setApart(e.setApart(lobby, true), false).apart).toBeUndefined();
    expect(() => e.setApart(e.advance(lobby, 0), true)).toThrow(/fixed once/);
  });
});

it("lets a clip on a slide play to its end on autopilot", () => {
  const slide = ask("1", { type: "slide", options: [], correct: [], clip: "x" });
  const g = e.advance(e.setAuto(seat(quizOf(slide, ask("2")), "Ann"), true, 0), 0);
  expect(g.phaseEndsAt).toBe(32_000);
});

describe("a score from 1 to 5", () => {
  const scale = (...texts: string[]) => ask("1", { type: "poll", correct: [], options: texts.map((text) => ({ id: text, text })) });
  const said = (...picks: string[]) => picks.map((pick) => ({ choices: [pick] }));
  it("has an average", () => {
    expect(e.average(scale("1", "2", "3", "4", "5"), said("5", "4", "4"))).toBeCloseTo(13 / 3);
    expect(e.average(scale("-1", "0", "2,5"), said("2,5", "-1"))).toBe(0.75);
    expect(e.average(scale("1", "2"), said("2", "gone"))).toBe(2);
    expect(e.average(scale("1", "2"), [])).toBeNull();
  });
  it("is only that when all options are numbers in a poll", () => {
    for (const texts of [["1", "2", "many"], ["1", ""], ["1a", "2"], []]) expect(e.average(scale(...texts), said("1")), texts.join()).toBeNull();
    expect(e.average({ ...scale("1", "2"), type: "choice" }, said("1"))).toBeNull();
    expect(e.average({ ...scale("1"), options: [{ id: "1", text: "1", image: "x" }] }, said("1"))).toBeNull();
  });
  it("stays in order when the rest is shuffled", () => {
    const quiz = quizOf(ask("0"), scale("1", "2", "3", "4"));
    const mixed = e.shuffle(e.createGame(quiz, "123456", 0), () => 0).quiz.questions;
    expect(mixed.find((q) => q.id === "1")!.options.map((o) => o.text)).toEqual(["1", "2", "3", "4"]);
    expect(mixed.find((q) => q.id === "0")!.options.map((o) => o.id)).not.toEqual(["a", "b", "c"]);
  });
});

describe("everyone together", () => {
  const quiz = quizOf(ask("1"), ask("2", { type: "poll", correct: [] }), ask("3", { type: "estimate", options: [], correct: [], target: 10 }), ask("4"));
  const start = () => e.setTeams(e.setTeams(seat(quiz, "Ann", "Bo", "Cas", "Dee"), 2), e.TOGETHER);
  it("has no teams, and can go back to everyone for themselves", () => {
    const g = start();
    expect(g).toMatchObject({ teams: undefined, together: true });
    expect(Object.values(g.players).map((p) => p.team)).toEqual([undefined, undefined, undefined, undefined]);
    expect(e.setTeams(g, 0).together).toBeUndefined();
    expect(e.setTeams(g, 2)).toMatchObject({ teams: 2, together: undefined });
  });
  it("counts right answers out of the chances there were", () => {
    const one = round(start(), { Ann: { pick: "a" }, Bo: { pick: "a" }, Cas: { pick: "b" } });
    expect(e.together(one)).toEqual({ right: 2, asked: 4, stars: 1 });
    const poll = round(next(one), { Ann: { pick: "a" } });
    expect(e.together(poll)).toEqual({ right: 2, asked: 4, stars: 1 });
    // Two of four can be right about a number; when three are equally close, it was a question for three.
    const guess = round(next(poll), { Ann: { text: "9" }, Bo: { text: "9" }, Cas: { text: "11" }, Dee: { text: "50" } });
    expect(e.together(guess)).toEqual({ right: 5, asked: 7, stars: 2 });
    const last = round(next(guess), { Ann: { pick: "a" }, Bo: { pick: "a" }, Cas: { pick: "a" }, Dee: { pick: "a" } });
    expect(e.together(last)).toEqual({ right: 9, asked: 11, stars: 2 });
    expect(e.together(start())).toEqual({ right: 0, asked: 0, stars: 0 });
  });
  it("asks nothing of who was not there yet, and lets nobody make up for the mistakes of others", () => {
    const one = round(start(), { Ann: { pick: "a" }, Bo: { pick: "a" }, Cas: { pick: "a" } });
    expect(e.together(e.join(one, { id: "Eve", name: "Eve", look }, 900_000))).toEqual({ right: 3, asked: 4, stars: 2 });
    const seated = e.setTeams(seat(quizOf(ask("3", { type: "estimate", options: [], correct: [], target: 10 })), "Ann", "Bo", "Cas"), e.TOGETHER);
    const only = { ...seated, players: Object.fromEntries(Object.values(seated.players).map((p) => [p.id, { ...p, joinedAt: 0 }])) };
    expect(e.together(round(only, { Ann: { text: "9" }, Bo: { text: "9" }, Cas: { text: "9" } }))).toEqual({ right: 3, asked: 3, stars: 3 });
    // Someone who leaves takes the answer along, and the chance.
    const three = round(only, { Ann: { text: "9" }, Bo: { text: "9" }, Cas: { text: "50" } });
    expect(e.together(e.removePlayer(three, "Bo", 1))).toEqual({ right: 1, asked: 1, stars: 3 });
    expect(e.removePlayer(three, "Cas", 1).closestAt).toEqual([2]);
    // A game from before it was kept how many were equally close.
    expect(e.together({ ...round(only, { Ann: { text: "9" }, Bo: { text: "9" } }), closestAt: undefined })).toEqual({ right: 1, asked: 1, stars: 3 });
  });
  it("starts and ends a quiz where nothing counts without a score", () => {
    const poll = e.setTeams(seat(quizOf(ask("1", { type: "poll", correct: [] })), "Ann"), e.TOGETHER);
    expect(e.playerView(round(poll, { Ann: { pick: "a" } }), "Ann")!.together).toEqual({ right: 0, asked: 0, stars: 0 });
  });
  it("tells phones the score of the room and nobody's place above them", () => {
    const g = e.advance(e.advance(start(), 100_000), 100_000);
    expect(e.playerView(g, "Bo")!.together).toBeUndefined();
    const one = round(start(), { Ann: { pick: "a" } });
    expect(e.playerView(one, "Bo")).toMatchObject({ together: { right: 1, asked: 4, stars: 0 }, ahead: null });
    const over = e.endGame(one, 200_000);
    expect(e.playerView(over, "Bo")!.together).toEqual({ right: 1, asked: 4, stars: 0 });
    expect(e.summary(over)).toMatchObject({ winners: [], winningTeams: [] });
  });
});

describe("a question that turns out to be wrong", () => {
  const quiz = quizOf(ask("1"), ask("2", { double: true }), ask("3"));
  const first = () => round(seat(quiz, "Ann", "Bo", "Cas"), { Ann: { pick: "a", ms: 1000 }, Bo: { pick: "b" }, Cas: { pick: "a", ms: 3000 } });
  const says = { Ann: { pick: "a", ms: 2000 }, Bo: { pick: "a", ms: 2500, hoot: true }, Cas: { pick: "b", ms: 4000, hoot: true } };
  const second = () => round(next(first()), says);
  const standing = (g: Game) => Object.values(g.players).map(({ name, score, streak, bestStreak, correctCount, correctMs, bigHootOn }) => ({ name, score, streak, bestStreak, correctCount, correctMs, bigHootOn }));
  it("leaves everyone where they were, and can come back", () => {
    const out = e.setCounts(second(), "2", false);
    expect(standing(second())).not.toEqual(standing(first()));
    expect(standing(out)).toEqual(standing(first()));
    expect(e.currentQuestion(out)!.off).toBe(true);
    const back = e.setCounts(out, "2", true);
    expect(standing(back)).toEqual(standing(second()));
    expect(e.currentQuestion(back)!.off).toBeUndefined();
    // The game goes on as if it had not been asked.
    const after = round(next(out), { Ann: { pick: "a", ms: 0 }, Bo: { pick: "a", hoot: true } });
    expect(after.players.Ann).toMatchObject({ streak: 2, bestStreak: 2, correctCount: 2 });
    expect(after.answers["3"]!.Bo).toMatchObject({ bigHoot: true, correct: true });
  });
  it("counts nowhere", () => {
    const out = e.setCounts(second(), "2", false);
    expect(e.playerView(out, "Ann")!.result).toMatchObject({ off: true, correct: null, points: 0, answers: [] });
    expect(e.playerView(second(), "Ann")!.result!.off).toBeUndefined();
    expect(e.hardQuestions(round(next(first()), {})).map((q) => q.id)).toEqual(["2"]);
    expect(e.hardQuestions(e.setCounts(round(next(first()), {}), "2", false))).toEqual([]);
    expect(e.together(out)).toMatchObject({ right: 2, asked: 3 });
    expect(e.remoteView(out).question).toMatchObject({ off: true, scored: true });
    expect(e.remoteView(second()).question!.off).toBeUndefined();
  });
  it("only happens to the question on the screen, once", () => {
    const g = second();
    expect(e.setCounts(g, "1", false)).toBe(g);
    expect(e.setCounts(g, "2", true)).toBe(g);
    const out = e.setCounts(g, "2", false);
    expect(e.setCounts(out, "2", false)).toBe(out);
    const over = e.advance(g, 0);
    expect(e.setCounts(over, "2", false)).toBe(over);
    const poll = round(seat(quizOf(ask("1", { type: "poll", correct: [] })), "Ann"), { Ann: { pick: "a" } });
    expect(e.setCounts(poll, "1", false)).toBe(poll);
    expect(e.remoteView(poll).question!.scored).toBe(false);
  });
  it("leaves alone who came in later, and typed answers that were wrong", () => {
    const late = e.join(second(), { id: "Eve", name: "Eve", look }, 900_000);
    expect(e.setCounts(late, "2", false).players.Eve).toEqual(late.players.Eve);
    const typed = round(seat(quizOf(ask("1", { type: "text", options: [], correct: [], accepted: ["x"] })), "Ann", "Bo"), { Ann: { text: "y" } });
    const right = e.accept(typed, "1", "y");
    const out = e.setCounts(right, "1", false);
    expect(out.players.Ann).toMatchObject({ score: 0, streak: 0, bestStreak: 0, correctCount: 0 });
    expect(e.setCounts(out, "1", true).players).toEqual(right.players);
    expect([e.accept(out, "1", "z"), e.unaccept(out, "1", "y")]).toEqual([out, out]);
    expect(e.remoteView(right).accepted).toHaveLength(1);
    expect([e.remoteView(out).accepted, e.remoteView(out).others]).toEqual([[], []]);
  });
});

it("lets a number key pick what it says, before the place it stands for", () => {
  const key = (digit: number, ...texts: string[]) => e.optionForKey(texts.map((text) => ({ text })), digit)?.text;
  expect([key(3, "2", "3", "4", "5"), key(2, "2", " 3 "), key(1, "2", "3")]).toEqual(["3", "2", undefined]);
  expect([key(1, "yes", "no"), key(2, "yes", "no"), key(3, "yes", "no"), key(0, "yes")]).toEqual(["yes", "no", undefined, undefined]);
  expect([key(3, "2", " 3 ", "4"), key(1, " 12 ", "no"), key(1, "Area 51", "Mars")]).toEqual([" 3 ", undefined, "Area 51"]);
  expect([key(1, "1 leg", "2 legs"), key(2, "none", "12")]).toEqual(["1 leg", undefined]);
});

describe("what a phone shows after a question", () => {
  const spot = { x: 5, y: 5, r: 10, ratio: 1 };
  const quiz = quizOf(ask("1", { type: "pin", options: [], correct: [], image: "i", spot }), ask("2"));
  const open = () => {
    const g = e.setApart(seat(quiz, "Ann", "Bo"), true);
    return e.advance(e.advance(g, 100_000), 100_000);
  };
  const shown = (g: Game) => e.advance(g, 101_000);
  it("has the right spot for people at home, and only then", () => {
    expect(JSON.stringify(e.playerView(open(), "Ann"))).not.toContain('"spot"');
    expect(e.playerView(shown(open()), "Ann")!.result!.place).toEqual({ image: "i", spot });
    expect(e.playerView(shown({ ...open(), apart: undefined }), "Ann")!.result!.place).toBeUndefined();
    expect(e.playerView(e.setCounts(shown(open()), "1", false), "Ann")!.result!.place).toBeUndefined();
  });
  it("blames nobody for a question from before they came in", () => {
    const g = e.join(shown(open()), { id: "Eve", name: "Eve", look }, 102_000);
    expect(e.playerView(g, "Eve")).toMatchObject({ late: true });
    expect(e.playerView(g, "Ann")!.late).toBeUndefined();
    expect(e.playerView({ ...g, closedAt: undefined }, "Eve")!.late).toBeUndefined();
    const on = e.advance(e.advance(g, 103_000), 104_000);
    expect(e.playerView(on, "Eve")!.late).toBeUndefined();
  });
});

describe("only some questions of a long quiz", () => {
  const slide = (id: string) => ask(id, { type: "slide", options: [], correct: [] });
  const many = (from: number, n: number) => Array.from({ length: n }, (_, i) => ask(String(from + i)));
  const quiz = quizOf(slide("s1"), ...many(1, 8), slide("s2"), ...many(9, 8), slide("s3"));
  const ids = (g: Game) => g.quiz.questions.map((q) => q.id);
  const begin = (length: number, pin = "123456") => e.advance(e.setLength({ ...seat(quiz, "Ann"), pin }, length), 0);
  it("keeps their order and gives other ones another time", () => {
    const five = ids(begin(5));
    // What the phone of the host reads out before the start must be what comes.
    const lobby = { ...e.setLength({ ...seat(quizOf(...many(1, 20)), "Ann"), pin: "654321" }, 5), remote: "k" };
    expect(e.remoteView(lobby).upNext).toBeUndefined();
    expect(e.remoteView(e.setLength(lobby, 0)).upNext).toBe(lobby.quiz.questions[0]!.prompt);
    expect(five.filter((id) => !id.startsWith("s"))).toHaveLength(5);
    expect(five).toEqual(ids(seat(quiz, "Ann")).filter((id) => five.includes(id)));
    expect(ids(begin(5))).toEqual(five);
    expect(new Set(["111111", "222222", "333333", "444444"].map((pin) => ids(begin(5, pin)).join())).size).toBe(4);
    // Every question gets its turn.
    const seen = new Set(Array.from({ length: 60 }, (_, i) => ids(begin(5, String(100_000 + i)))).flat());
    expect(seen.size).toBe(19);
  });
  it("drops a slide that would introduce nothing", () => {
    const parts = quizOf(slide("s1"), ask("1"), slide("s2"), ...many(2, 5), slide("s3"));
    for (let i = 0; i < 40; i++) {
      const now = ids(e.advance(e.setLength({ ...seat(parts, "Ann"), pin: String(200_000 + i) }, 5), 0));
      expect(now.includes("s1")).toBe(now.includes("1"));
      expect([now.includes("s2"), now.at(-1)]).toEqual([true, "s3"]);
    }
  });
  it("offers at most eight wrong answers on the phone of the host", () => {
    const names = Array.from({ length: 10 }, (_, i) => `P${i}`);
    const g = seat(quizOf(ask("1", { type: "text", options: [], correct: [], accepted: ["x"] })), ...names);
    const shown = round(g, Object.fromEntries(names.map((name, i) => [name, { text: `w${i}` }])));
    expect(e.remoteView({ ...shown, remote: "k" }).others).toHaveLength(8);
  });
  it("leaves a quiz that is short enough, and takes only lengths there are", () => {
    expect(ids(begin(20))).toEqual(ids(seat(quiz, "Ann")));
    expect(ids(begin(0))).toEqual(ids(seat(quiz, "Ann")));
    expect(e.setLength(e.setLength(seat(quiz, "Ann"), 5), 0).length).toBeUndefined();
    expect(() => e.setLength(seat(quiz, "Ann"), 7)).toThrow("Pick one of the lengths.");
    expect(() => e.setLength(begin(5), 10)).toThrow("The rules are fixed");
  });
});

it("has one winner, also when others have shells", () => {
  const g = round(seat(quizOf(ask("1")), "Ann", "Bo", "Cas"), { Ann: { pick: "a" }, Bo: { pick: "a", ms: 8000 } });
  expect(g.players.Bo!.score).toBeGreaterThan(0);
  expect(e.summary(e.endGame(g, 0)).winners).toEqual(["Ann"]);
});

it("has no winner when nobody has a shell", () => {
  const g = seat(quizOf(ask("1", { type: "poll", correct: [] })), "Ann", "Bo");
  expect(e.summary(e.endGame(g, 0))).toMatchObject({ winners: [], winningTeams: [] });
  expect(e.summary(e.endGame(e.setTeams(g, 2), 0))).toMatchObject({ winners: [], winningTeams: [] });
  expect(e.summary(e.endGame(e.setTeams(g, 1), 0)).together).toBe(true);
});

describe("voting on the words of the room", () => {
  const names = ["Ann", "Bo", "Cas", "Dee", "Eve", "Fay", "Gus", "Hal"];
  const quiz = quizOf(ask("1", { type: "cloud", options: [], correct: [], note: "n" }), ask("2"));
  const words = (says: string[]) => round(seat(quiz, ...names), Object.fromEntries(says.map((text, i) => [names[i]!, { text, ms: i }])));
  const keys = (g: Game) => e.grouped(Object.values(g.answers["1"]!)).map((w) => w.key);
  it("asks a poll next, with what was given most and without what the host hid", () => {
    const g = words(["Sea", "wood", "Zoo", "WOOD", "beach", "zoo", "Zoo", "rude"]);
    const now = e.voteOn(g, "1", keys(g).filter((k) => k !== "rude"), 9);
    expect(now).toMatchObject({ phase: "ready", index: 1 });
    expect(now.quiz.questions.map((q) => q.id)).toEqual(["1", "1-vote", "2"]);
    expect(now.quiz.questions[1]).toMatchObject({ type: "poll", prompt: quiz.questions[0]!.prompt, note: undefined });
    expect(now.quiz.questions[1]!.options.map((o) => o.text)).toEqual(["Zoo", "wood", "Sea", "beach"]);
    expect(new Set(now.quiz.questions[1]!.options.map((o) => o.id)).size).toBe(4);
    const voted = round({ ...now, phase: "ready" }, {});
    expect(voted.quiz.questions).toHaveLength(3);
    expect(e.voteOn(now, "1", keys(g), 9)).toBe(now);
  });
  it("takes six at most, two at least, and nothing nobody said", () => {
    const g = words(["a", "b", "c", "d", "e", "f", "g", "h"]);
    expect(e.voteOn(g, "1", [...keys(g), "x"], 9).quiz.questions[1]!.options).toHaveLength(6);
    expect(e.voteOn(g, "1", ["a", "b"], 9).quiz.questions[1]!.options).toHaveLength(2);
    expect(() => e.voteOn(g, "1", ["a", "x"], 9)).toThrow("There is nothing to choose from yet.");
    expect(e.voteOn(g, "2", keys(g), 9)).toBe(g);
    const over = e.endGame(g, 9);
    expect(e.voteOn(over, "1", keys(g), 9)).toBe(over);
    const other = round(seat(quizOf(ask("1")), "Ann"), { Ann: { pick: "a" } });
    expect(e.voteOn(other, "1", ["a", "b"], 9)).toBe(other);
  });
});

it("numbers questions and not slides", () => {
  const slide = (id: string) => ask(id, { type: "slide", options: [], correct: [] });
  const list = [slide("s"), ask("1"), slide("t"), ask("2"), ask("3")];
  expect(list.map((_, i) => e.numbering(list, i))).toEqual([null, { n: 1, total: 3 }, null, { n: 2, total: 3 }, { n: 3, total: 3 }]);
  expect(e.numbering(list, -1)).toBeNull();
  expect(e.numbering(list, 5)).toBeNull();
});

describe("an answer that is partly right", () => {
  const five = ["a", "b", "c", "d", "e"].map((id) => ({ id, text: id }));
  const three = (extra: Partial<Question> = {}) => ask("1", { options: five, correct: ["a", "b", "c"], ...extra });
  const score = (q: Question, say: Say) => round(seat(quizOf(q), "Ann", "Bo"), { Ann: say }).players.Ann!;
  it("earns a part, and a wrong pick takes a right one away", () => {
    for (const [pick, points] of [["a", 33], ["ab", 67], ["abd", 17], ["ad", 0], ["abde", 0], ["abcd", 50], ["abcde", 0], ["de", 0]] as const)
      expect(score(three(), { pick: [...pick] }), pick).toMatchObject({ score: points, streak: 0, correctCount: 0 });
    expect(score(three({ double: true }), { pick: ["a", "b"] }).score).toBe(134);
    // Nothing but right answers.
    expect(score(ask("1", { options, correct: ["a", "b", "c"] }), { pick: ["a", "b"] }).score).toBe(67);
    // However fast or slow.
    expect(score(three(), { pick: ["a", "b"], ms: 9000 }).score).toBe(67);
  });
  it("costs shells after a Big Splash, as any answer that is not right", () => {
    const g = play(seat(quizOf(ask("0"), three()), "Ann", "Bo"), { Ann: { pick: "a" } }, { Ann: { pick: ["a", "b"], hoot: true } });
    expect(g.players.Ann!.score).toBe(100);
  });
  it("earns nothing when there is one right answer", () => {
    expect(score(ask("1"), { pick: "b" }).score).toBe(0);
  });
  it("goes when the question does not count", () => {
    const g = round(seat(quizOf(three()), "Ann", "Bo"), { Ann: { pick: ["a", "b"] } });
    expect(e.setCounts(g, "1", false).players.Ann!.score).toBe(0);
    expect(e.setCounts(e.setCounts(g, "1", false), "1", true).players.Ann!.score).toBe(67);
  });
});

it("moves a seat to another phone, with everything on it", () => {
  const g = round(seat(quizOf(ask("1"), ask("2")), "Ann", "Bo"), { Ann: { pick: "a" }, Bo: { pick: "b" } });
  const moved = e.moveSeat(g, "Ann", "New");
  expect(Object.keys(moved.players).sort()).toEqual(["Bo", "New"]);
  expect(moved.players.New).toEqual({ ...g.players.Ann, id: "New" });
  expect(moved.answers["1"]).toEqual({ New: g.answers["1"]!.Ann, Bo: g.answers["1"]!.Bo });
  expect(e.playerView(moved, "Ann")).toBeNull();
  expect(() => e.moveSeat(moved, "Ann", "Other")).toThrow(/already used/);
  // Someone without an answer gets none.
  expect(e.moveSeat(round(seat(quizOf(ask("1")), "Ann", "Bo"), { Bo: { pick: "a" } }), "Ann", "New").answers["1"]).not.toHaveProperty("New");
});

it("names who had it right first", () => {
  const g = (says: Record<string, Say>, extra: Partial<Question> = {}) => round(seat(quizOf(ask("1", extra)), "Ann", "Bo", "Cas"), says);
  const both = { Ann: { pick: "a", ms: 3000 }, Bo: { pick: "a", ms: 1200 }, Cas: { pick: "b", ms: 100 } };
  expect(e.fastest(g(both))).toEqual({ name: "Bo", ms: 1200 });
  expect(e.fastest({ ...g(both), calm: true })).toBeNull();
  expect(e.fastest({ ...g(both), together: true })).toBeNull();
  expect(e.fastest(e.advance(g(both), 0))).toBeNull();
  expect(e.fastest(e.setCounts(g(both), "1", false))).toBeNull();
  // A tie, nobody right, nobody else, and a race that is about something else.
  expect(e.fastest(g({ Ann: { pick: "a", ms: 5 }, Bo: { pick: "a", ms: 5 } }))).toBeNull();
  expect(e.fastest(g({ Ann: { pick: "b" }, Bo: { pick: "b" } }))).toBeNull();
  expect(e.fastest(g({ Ann: { pick: "a", ms: 5 } }))).toBeNull();
  expect(e.fastest(g({ Ann: { text: "9" }, Bo: { text: "50", ms: 9 } }, { type: "estimate", target: 9, options: [], correct: [] }))).toBeNull();
  expect(e.fastest(g({ Ann: { pick: "a", ms: 5 }, Cas: { pick: "b" } }))).toMatchObject({ name: "Ann" });
});

it("remembers how long an answer really took after extra time", () => {
  let g = e.advance(e.advance(seat(quizOf(ask("1", { seconds: 10 })), "Ann"), 0), 0);
  g = e.extend(g, 0, 5_000);
  const late = e.submitAnswer(g, "Ann", { questionId: "1", choices: ["a"], text: "", bigHoot: false }, 14_000);
  expect(late.answers["1"]!.Ann!.ms).toBe(14_000);
  // In the last moment that still counts, not longer than the question was open.
  const last = e.submitAnswer(g, "Ann", { questionId: "1", choices: ["a"], text: "", bigHoot: false }, g.phaseEndsAt! + 1);
  expect(last.answers["1"]!.Ann!.ms).toBe(20_000);
});

it("wants a name others can see", () => {
  const g = e.createGame(quizOf(ask("1")), "123456", 0);
  expect(() => e.join(g, { id: "x", name: " \u200b\u2060 ", look }, 0)).toThrow("Pick a name first.");
  const ann = e.join(g, { id: "x", name: "Ann", look }, 0);
  expect(() => e.join(ann, { id: "y", name: "an\u200bn", look }, 0)).toThrow("already has that name");
  // Joined emoji keep what joins them.
  expect(e.join(ann, { id: "y", name: "👩\u200d🚀", look }, 0).players.y!.name).toBe("👩\u200d🚀");
});

it("a long name never ends in half an emoji", () => {
  const family = "👨‍👩‍👧‍👦";
  expect(e.shortName(`${family}🦦🇧🇪`)).toBe(`${family}🦦`);
  expect(e.shortName("A very long name that goes on")).toBe("A very long name");
  expect(e.shortName("aaaaaaaaaaaaaaae\u0301")).toBe("aaaaaaaaaaaaaaa");
  expect(e.shortName(`${"a".repeat(13)}👍🏽`)).toBe("a".repeat(13));
  expect(e.shortName(`${"a".repeat(12)}👍🏽b`)).toBe(`${"a".repeat(12)}👍🏽`);
  expect(e.shortName("\u0301".repeat(20))).toBe("\u0301".repeat(16));
});

it("the crown is for the whole winning team, or for whoever is first", () => {
  const teams = [{ team: 1, score: 50, players: 1, rank: 1 }, { team: 0, score: 40, players: 2, rank: 2 }];
  expect(e.wearsCrown(1, 0, teams)).toBe(false);
  expect(e.wearsCrown(2, 1, teams)).toBe(true);
  expect(e.wearsCrown(1, 1, [{ team: 1, score: 0, players: 1, rank: 1 }])).toBe(false);
  expect(e.wearsCrown(1, undefined, [])).toBe(true);
  expect(e.wearsCrown(2, undefined, [])).toBe(false);
});

it("the door says at once that nobody can come in, and where to go instead", () => {
  const game = { phase: "question", locked: false, nextPin: "222222" } as const;
  expect(e.door(game, null)).toEqual({});
  expect(e.door({ ...game, locked: true }, null)).toEqual({ closed: "locked" });
  expect(e.door({ ...game, phase: "finished", locked: true }, { phase: "lobby" })).toEqual({ closed: "over", nextPin: "222222" });
  expect(e.door({ ...game, phase: "finished" }, { phase: "finished" })).toEqual({ closed: "over" });
});

describe("what a phone is sent", () => {
  const picture = (id: string, extra: Partial<Question> = {}) => ask(id, { image: "photo", ...extra });
  const spot = { x: 50, y: 50, r: 10, ratio: 1 };
  const pin = picture("p", { type: "pin", options: [], correct: [], spot });
  const shown = (q: Question, apart: boolean) => {
    const g = seat(quizOf(q), "Ann");
    const open = e.advance(e.advance({ ...g, apart: apart || undefined }, 0), 0);
    return { open: e.playerView(open, "Ann")!, over: e.playerView(e.advance(open, 100), "Ann")!.result! };
  };
  it("a picture only for who does not see the big screen", () => {
    const near = shown(picture("1"), false);
    expect([near.open.question!.image, near.over.picture, near.over.place]).toEqual([undefined, undefined, undefined]);
    const far = shown(picture("1"), true);
    expect([far.open.question!.image, far.over.picture, far.over.place]).toEqual(["photo", "photo", undefined]);
  });
  it("or to tap on", () => {
    const near = shown(pin, false);
    expect([near.open.question!.image, near.over.picture, near.over.place]).toEqual(["photo", undefined, undefined]);
    // The same picture, with the right spot on it, is enough.
    const far = shown(pin, true);
    expect([far.over.picture, far.over.place]).toEqual([undefined, { image: "photo", spot }]);
  });
  it("the next game only where there is room for it", () => {
    const g = { ...seat(quizOf(ask("1")), "Ann"), nextPin: "222222" };
    expect(e.playerView(g, "Ann")!.nextPin).toBe("222222");
    expect(e.playerView(e.advance(g, 0), "Ann")!.nextPin).toBeUndefined();
  });
});

it("only counts an average when every option is a number", () => {
  const poll = (...texts: string[]) => ask("1", { type: "poll", correct: [], options: texts.map((text, i) => ({ id: `${i}`, text })) });
  const said = [{ choices: ["0"] }, { choices: ["1"] }];
  expect(e.average(poll(" 10 ", "7,25"), said)).toBe(8.625);
  expect(e.average(poll("1", "2 times"), said)).toBeNull();
  expect(e.average(poll("nr 1", "2"), said)).toBeNull();
});

it("deals the teams in the order people came in", () => {
  const g = seat(quizOf(ask("1")), "Ann", "Bo", "Cas", "Dee");
  // A database gives them back in any order.
  const mixed = { ...g, players: Object.fromEntries(["Cas", "Dee", "Ann", "Bo"].map((id) => [id, g.players[id]!])) };
  const dealt = e.setTeams(mixed, 2).players;
  expect(["Ann", "Bo", "Cas", "Dee"].map((id) => dealt[id]!.team)).toEqual([0, 1, 0, 1]);
  expect(e.ranking(mixed).map((r) => r.player.id)).toEqual(["Ann", "Bo", "Cas", "Dee"]);
  expect(() => e.setTeams(g, 9)).toThrow("Pick 2, 3 or 4 teams.");
  expect(e.teamRanking(e.setTeams(g, 4)).map((team) => team.team)).toEqual([0, 1, 2, 3]);
});

it("spells an answer like the first who gave it", () => {
  expect(e.grouped([{ text: "GENT!", ms: 900 }, { text: "Gent", ms: 100 }, { text: "gent", ms: 500 }])).toEqual([{ key: "gent", text: "Gent", count: 3 }]);
});

it("offers the remote no words to count as right in a word cloud", () => {
  const g = round(seat(quizOf(ask("1", { type: "cloud", options: [], correct: [] })), "Ann"), { Ann: { text: "nice" } });
  expect(e.remoteView(g).others).toEqual([]);
  // But to vote on.
  expect(e.remoteView(g).words).toEqual([{ key: "nice", text: "nice", count: 1 }]);
  expect(e.remoteView(e.advance(g, 0)).words).toEqual([]);
});

it("only lets in names from the dice when the host wants that", () => {
  const g = e.setDice(e.createGame(quizOf(ask("1")), "123456", 0), true);
  const join = (name: string) => e.join(g, { id: "x", name, look }, 0);
  expect(() => join("Sleepy Bum")).toThrow("the dice picks your name");
  expect(join("Dappere Das").players.x!.name).toBe("Dappere Das");
  expect(join("Brave Fox").players.x!.name).toBe("Brave Fox");
  expect(e.door(g, null)).toEqual({ dice: true });
  expect(e.setDice(g, false).dice).toBeUndefined();
  expect(() => e.setDice(e.advance(join("Brave Fox"), 0), false)).toThrow("rules are fixed");
});

it("puts a shuffled quiz back as it was", () => {
  const quiz = quizOf(...["1", "2", "3", "4", "5"].map((id) => ask(id)));
  const g = e.createGame(quiz, "123456", 0);
  const mixed = e.shuffle(g, () => 0.2);
  expect(mixed.quiz).not.toEqual(quiz);
  expect(e.shuffle(mixed, () => 0.2)).toEqual({ ...g, shuffled: undefined, unshuffled: undefined });
});

it("asks other questions as long as there are any that evening", () => {
  const quiz = quizOf(...Array.from({ length: 12 }, (_, i) => ask(`${i}`)));
  const games: Game[] = [];
  const begin = (pin: string) => {
    const lobby = { ...seat(quiz, "Ann"), pin };
    const g = e.endGame({ ...e.advance(e.setLength(lobby, 5), 0, e.playedBefore("q", games, 1000)), index: 4 }, 0);
    games.push(g);
    return g.quiz.questions.map((q) => q.id);
  };
  const asked = [begin("111111"), begin("222222"), begin("333333")];
  expect(new Set([...asked[0]!, ...asked[1]!]).size).toBe(10);
  // The last two that are left, and three old ones.
  expect(new Set(asked.flat()).size).toBe(12);
  expect(e.playedBefore("other", games, 1000)).toEqual([]);
  expect(e.playedBefore("q", games, e.SAME_EVENING_MS)).toEqual([]);
  expect(e.playedBefore("q", [{ ...games[0]!, index: 1 }, { ...games[0]!, phase: "lobby" }], 1000)).toEqual(asked[0]!.slice(0, 2));
});

it("shows no standings after a question without points, not even one that was taken out", () => {
  const poll = ask("1", { type: "poll", correct: [] });
  const after = (...questions: Question[]) => e.advance(round(seat(quizOf(...questions), "Ann"), {}), 0);
  expect(after(poll, ask("2"))).toMatchObject({ phase: "ready", index: 1 });
  expect(after(ask("1", { type: "cloud", options: [], correct: [] }), ask("2"))).toMatchObject({ phase: "ready", index: 1 });
  expect(after(poll).phase).toBe("finished");
  expect(after(ask("1"), poll).phase).toBe("standings");
  expect(e.advance(e.setCounts(round(seat(quizOf(ask("1"), poll), "Ann"), {}), "1", false), 0).phase).toBe("standings");
  // A cloud is there to talk about.
  const auto = (q: Question) => { const g = round(e.setAuto(seat(quizOf(q), "Ann"), true, 0), {}); return g.phaseEndsAt! - g.phaseStartedAt; };
  expect([auto(poll), auto({ ...poll, type: "cloud", options: [] })]).toEqual([8000, 20_000]);
});

it("plays again by the same rules, mixed anew", () => {
  const quiz = quizOf(...["1", "2", "3", "4", "5", "6"].map((id) => ask(id)));
  const rules = { teams: 2, length: 5, calm: true, roomy: true, dice: true, apart: true, auto: true };
  const lobby = e.createGame(quiz, "654321", 9);
  expect(e.likeBefore(lobby, { ...seat(quiz, "Ann"), ...rules }, () => 0)).toEqual({ ...lobby, ...rules });
  expect(e.likeBefore(lobby, { ...seat(quiz, "Ann"), together: true }, () => 0).together).toBe(true);
  const mixed = e.likeBefore(lobby, { ...seat(quiz, "Ann"), shuffled: true }, () => 0);
  expect(mixed.shuffled).toBe(true);
  expect(mixed.quiz.questions.map((q) => q.id)).not.toEqual(quiz.questions.map((q) => q.id));
});
