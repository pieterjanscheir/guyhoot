import { describe, expect, it } from "vitest";
import { quizProblems } from "./engine";
import { changeType, duplicateQuestion, duplicateQuiz, isBlank, MAX_QUESTIONS, newQuestion, newQuiz, notYetIn, parseQuizFile, reasonable, revengeQuiz, switchType, withAccepted } from "./quiz";
import { readyMadeQuizzes, startQuizzes } from "./ready-made";
import type { Question, QuestionType } from "./types";

const types: QuestionType[] = ["choice", "boolean", "text", "poll", "estimate"];
const file = (question: object, quiz: object = {}) =>
  parseQuizFile(JSON.stringify({ title: "T", questions: [{ type: "choice", prompt: "p", ...question }], ...quiz }))[0]!;

describe("editing", () => {
  it("keeps a slow picture slow", () => {
    const slow = (value: unknown) => parseQuizFile(JSON.stringify({ title: "T", questions: [{ type: "poll", slow: value }] }))[0]!.questions[0]!.slow;
    expect([slow(true), slow("yes"), slow(undefined)]).toEqual([true, undefined, undefined]);
  });

  it("starts blank, and stops being blank once anything is filled in", () => {
    for (const type of types) expect(isBlank(newQuestion(type)), type).toBe(true);
    const q = newQuestion();
    for (const change of [{ prompt: "x" }, { note: "x" }, { image: "x" }, { clip: "x" }, { target: 0 }, { accepted: ["x"] }, { options: [{ id: "a", text: "x" }] }])
      expect(isBlank({ ...q, ...change }), JSON.stringify(change)).toBe(false);
    expect(quizProblems(newQuiz()).length).toBeGreaterThan(0);
  });

  it("keeps the wording between every pair of types, and never leaves impossible answers", () => {
    for (const from of types)
      for (const to of types) {
        const q: Question = { ...newQuestion(from), prompt: "Why?", note: "Because", seconds: 45, double: from !== "poll" };
        const next = changeType(q, to);
        expect(next).toMatchObject({ id: q.id, type: to, prompt: "Why?", note: "Because", seconds: 45 });
        expect(next.correct.every((id) => next.options.some((o) => o.id === id))).toBe(true);
        if (to === "poll") expect(next.double).toBe(false);
        if (to === "text" || to === "estimate") expect(next.options).toEqual([]);
      }
  });

  it("copies a question without sharing ids or lists with the original", () => {
    const q = readyMadeQuizzes[0]!.questions.find((x) => x.type === "choice")!;
    const copy = duplicateQuestion(q);
    expect(copy.id).not.toBe(q.id);
    expect(copy.options.map((o) => o.text)).toEqual(q.options.map((o) => o.text));
    expect(copy.options.some((o) => q.options.some((p) => p.id === o.id))).toBe(false);
    expect(copy.accepted).not.toBe(q.accepted);
  });

  it("cuts a long title for a revenge quiz without breaking an emoji", () => {
    const quiz = { ...newQuiz(), title: `${"x".repeat(69)}🦉🦉🦉` };
    const { title } = revengeQuiz(quiz, [], { suffix: "(revenge)", description: "" });
    expect(title.length).toBeLessThanOrEqual(80);
    expect(title.isWellFormed()).toBe(true);
    expect(title).toMatch(/ \(revenge\)$/);
  });
});

describe("a quiz file from someone else", () => {
  it("only keeps pictures that are embedded or uploaded", () => {
    const clip = (src: unknown) => file({ clip: src }).questions[0]!.clip;
    for (const good of ["data:audio/wav;base64,AAAA", "https://happy-owl-1.convex.cloud/api/storage/abc"]) expect(clip(good)).toBe(good);
    // Half a sound is no sound, so a long one is not cut off.
    for (const bad of ["data:audio/mpeg;base64,AAAA", "https://evil.example/x.wav", `data:audio/wav;base64,${"A".repeat(2_000_000)}`, 5, null])
      expect(clip(bad), String(bad).slice(0, 40)).toBeUndefined();
    const image = (src: unknown) => file({ image: src }).questions[0]!.image;
    expect(image("data:image/png;base64,AAAA")).toBeDefined();
    expect(image("https://happy-owl-1.convex.cloud/api/storage/abc")).toBeDefined();
    for (const bad of ["https://evil.example/track.gif", "javascript:alert(1)", "data:image/svg+xml;base64,AAAA", "http://a.convex.cloud/api/storage/x", "https://evil.example/?https://a.convex.cloud/api/storage/x", 5, null])
      expect(image(bad), String(bad)).toBeUndefined();
  });

  it("limits sizes and replaces nonsense with defaults", () => {
    const q = file({ prompt: "x".repeat(999), seconds: 7, double: "yes", options: Array.from({ length: 50 }, (_, id) => ({ id, text: "o".repeat(999) })), correct: [0, "unknown", { a: 1 }], note: 4 }).questions[0]!;
    expect(q.prompt).toHaveLength(240);
    expect(q).toMatchObject({ seconds: 20, double: false, note: undefined });
    expect(q.options).toHaveLength(6);
    expect(q.options[0]!.text).toHaveLength(120);
    expect(q.correct).toEqual([q.options[0]!.id]);
    expect(file({}, { questions: Array.from({ length: 500 }, () => ({ type: "text" })) }).questions).toHaveLength(MAX_QUESTIONS);
    expect(file({ type: "estimate", target: "12" }).questions[0]!.target).toBeUndefined();
  });

  it("counts a right answer that is listed twice once", () => {
    expect(file({ options: [{ id: "a", text: "x" }, { id: "b", text: "y" }], correct: ["a", "a"] }).questions[0]!.correct).toHaveLength(1);
  });

  it("refuses anything that is not a quiz", () => {
    for (const bad of ["", "null", "[]", "3", "{}", '{"title":1,"questions":[]}', '{"title":"x","questions":{}}', '{"title":"x","questions":[null]}'])
      expect(() => parseQuizFile(bad), bad).toThrow("That file is not a quiz from this app.");
  });
});

it("drops right answers together with the options they point to", () => {
  const cloud = { type: "cloud", prompt: "p", options: [{ id: "a", text: "x" }], correct: ["a"] };
  expect(parseQuizFile(JSON.stringify({ title: "T", questions: [cloud] }))[0]!.questions[0]).toMatchObject({ options: [], correct: [] });
});

describe("keeping what was counted as right", () => {
  const typed = (accepted: string[], extra: Partial<Question> = {}): Question => ({ ...newQuestion("text"), id: "t", prompt: "Where?", accepted, ...extra });
  const quiz = (...questions: Question[]) => ({ ...newQuiz(), id: "q", questions });
  it("adds only what is new", () => {
    const other = { ...newQuestion("choice"), id: "c" };
    const mine = quiz(other, typed(["Oostende", "+"]));
    const found = withAccepted(mine, quiz(typed(["Oostende", "+", "OOSTENDE!", "Ostend", "-"])))!;
    expect(found.added).toEqual(["Ostend", "-"]);
    expect(found.quiz).toEqual({ ...mine, questions: [other, typed(["Oostende", "+", "Ostend", "-"])] });
    expect(withAccepted(found.quiz, quiz(typed(["Ostend"])))).toBeNull();
  });
  it("leaves a question alone that changed since, or that is full", () => {
    const played = quiz(typed(["A", "B"]));
    expect(withAccepted(quiz(typed(["A"], { prompt: "Who?" })), played)).toBeNull();
    expect(withAccepted(quiz({ ...newQuestion("cloud"), id: "t", prompt: "Where?" }), played)).toBeNull();
    expect(withAccepted(quiz(typed(["A"], { id: "gone" })), played)).toBeNull();
    expect(withAccepted(quiz(typed(["A", ..."cdefghijk"])), played)).toBeNull();
    expect(withAccepted(quiz(typed(["A", ..."cdefghij"])), played)!.added).toEqual(["B"]);
  });
});

describe("a backup of all quizzes", () => {
  const restored = () => parseQuizFile(JSON.stringify(readyMadeQuizzes));
  it("brings back what is gone and nothing else", () => {
    const back = restored();
    expect(back.map((q) => q.title)).toEqual(readyMadeQuizzes.map((q) => q.title));
    expect(notYetIn([], back)).toEqual(back);
    expect(notYetIn(readyMadeQuizzes, back)).toEqual([]);
    expect(notYetIn(readyMadeQuizzes.slice(1), back)).toEqual([back[0]]);
  });
  it("sees a change in any part of a quiz", () => {
    const quiz = restored()[0]!;
    const [first, ...rest] = quiz.questions as [Question, ...Question[]];
    const other = [{ title: "x" }, { emoji: "x" }, { description: "x" }, { questions: rest }, { questions: [{ ...first, seconds: 5 }, ...rest] }, { questions: [{ ...first, correct: [first.options[1]!.id, first.options[2]!.id] }, ...rest] }, { questions: [{ ...first, options: first.options.with(0, { ...first.options[0]!, text: "x" }) }, ...rest] }];
    for (const change of other) expect(notYetIn([quiz], [{ ...quiz, ...change }]), JSON.stringify(change).slice(0, 60)).toHaveLength(1);
    expect(notYetIn([quiz], [duplicateQuiz(quiz, quiz.title)])).toEqual([]);
  });
  it("gives back what can be read, and names the rest", () => {
    for (const bad of ["[]", "[{}]"]) expect(() => parseQuizFile(bad)).toThrow("not a quiz from this app");
    const names: string[] = [];
    expect(parseQuizFile(JSON.stringify([...readyMadeQuizzes, { title: "x" }, null]), (name) => names.push(name))).toHaveLength(readyMadeQuizzes.length);
    expect(names).toEqual(["x", ""]);
  });
});

describe("a new question", () => {
  it("has what its type needs", () => {
    const shape = (type: QuestionType) => {
      const q = newQuestion(type);
      return [q.options.map((o) => o.text), q.correct.map((id) => q.options.findIndex((o) => o.id === id)), q.accepted];
    };
    expect(shape("choice")).toEqual([["", "", "", ""], [], []]);
    expect(shape("boolean")).toEqual([["True", "False"], [0], []]);
    expect(shape("text")).toEqual([[], [], [""]]);
    for (const type of ["estimate", "cloud", "pin", "slide"] as const) expect(shape(type), type).toEqual([[], [], []]);
    expect(newQuiz()).toMatchObject({ title: "", description: "", emoji: "🐚", questions: [{ type: "choice" }] });
  });

  it("is still blank with only spaces in it", () => {
    expect(isBlank({ ...newQuestion(), prompt: "  " })).toBe(true);
  });

  it("keeps its options between types that have them, and what else still fits", () => {
    const q: Question = { ...newQuestion("choice"), options: ["a", "b", "c"].map((id) => ({ id, text: id })), image: "i", clip: "c", slow: true, double: true };
    expect(changeType(q, "choice")).toBe(q);
    for (const type of ["poll", "order"] as const) {
      expect(changeType(q, type).options).toBe(q.options);
      expect(changeType(changeType(q, type), "choice").options).toBe(q.options);
    }
    expect(changeType(q, "boolean").options.map((o) => o.text)).toEqual(["True", "False"]);
    expect(changeType(q, "order")).toMatchObject({ image: "i", clip: "c", slow: true, double: true });
    expect(changeType(q, "pin")).toMatchObject({ image: "i", slow: true });
  });
});

it("reads only what belongs to a type of question, and leaves out what is missing", () => {
  const stray = { target: 3, unit: "km", spot: { x: 5, y: 5, r: 10, ratio: 1 } };
  const q = (extra: object) => file(extra).questions[0]!;
  expect(Object.keys(q({ type: "poll", ...stray }))).not.toEqual(expect.arrayContaining(["target"]));
  expect(Object.keys(q({ type: "poll", ...stray }))).not.toEqual(expect.arrayContaining(["spot"]));
  expect(q({ type: "estimate", ...stray })).toMatchObject({ target: 3, unit: "km" });
  expect(q({ type: "pin", ...stray })).toMatchObject({ spot: stray.spot });
  expect(q({ options: "x", correct: "x", accepted: "x" })).toMatchObject({ options: [], correct: [], accepted: [] });
  expect(q({ type: "text", accepted: Array.from({ length: 20 }, () => "x") }).accepted).toHaveLength(10);
  expect(q({ type: "slide", options: [{ id: "a", text: "x" }] }).options).toEqual([]);
  expect(file({}).emoji).toBe("🐚");
  expect(q({ clip: "x data:audio/wav;base64,AAAA" }).clip).toBeUndefined();
});

it("sees the same quiz when only the order of its right answers or fields differs", () => {
  const q: Question = { ...newQuestion(), prompt: "p", options: ["a", "b", "c"].map((id) => ({ id, text: id })), correct: ["c", "a"] };
  const quiz = { ...newQuiz(), questions: [q] };
  const turned = Object.fromEntries(Object.entries({ ...q, correct: ["a", "c"] }).reverse()) as Question;
  expect(notYetIn([quiz], [{ ...quiz, questions: [turned] }])).toEqual([]);
  expect(notYetIn([quiz], [{ ...quiz, questions: [{ ...q, correct: ["a", "b"] }] }])).toHaveLength(1);
});

it("brings back what was filled in when someone only looked at another type", () => {
  const abc = ["a", "b", "c"].map((id) => ({ id, text: id }));
  const choice: Question = { ...newQuestion("choice"), prompt: "p", options: abc, correct: ["b", "c"], image: "i" };
  const typed = switchType(choice, "text");
  expect(typed).toMatchObject({ type: "text", options: [], correct: [] });
  // What both types have, such as the question itself, stays as it is now.
  const back = switchType({ ...typed, prompt: "new" }, "choice", choice);
  expect(back).toEqual({ ...choice, prompt: "new" });
  expect(switchType(back, "text", { ...typed, accepted: ["x"] }).accepted).toEqual(["x"]);
  expect(switchType(typed, "choice").options.map((o) => o.text)).toEqual(["", "", "", ""]);
  expect(switchType(choice, "choice", typed)).toBe(choice);
  // A poll shares its options, so one that went there is gone here too.
  const poll = { ...switchType(choice, "poll"), options: abc.slice(0, 2) };
  expect(switchType(poll, "choice", choice)).toMatchObject({ options: abc.slice(0, 2), correct: ["b"] });
  expect(switchType(typed, "estimate", { ...newQuestion("estimate"), target: 5, unit: "km" })).toMatchObject({ target: 5, unit: "km" });
  const pin = { ...newQuestion("pin"), image: "i", spot: { x: 1, y: 2, r: 10, ratio: 1 } };
  expect(switchType(choice, "pin", pin).spot).toEqual(pin.spot);
  expect(switchType({ ...choice, image: "other" }, "pin", pin).spot).toBeUndefined();
});

it("starts a new library in the language of the reader", () => {
  expect(startQuizzes("nl").map((q) => q.title)).toEqual(["Ken jij je otters?", "Oudejaarsquiz", "België, min of meer"]);
  expect(startQuizzes("en")).toHaveLength(3);
  for (const quiz of [...startQuizzes("nl"), ...startQuizzes("en")]) expect(quizProblems(quiz), quiz.title).toEqual([]);
});

it("loses nothing on a walk along several types", () => {
  const start: Question = { ...newQuestion("order"), prompt: "p", image: "i", slow: true, double: true, options: ["a", "b"].map((id) => ({ id, text: id })) };
  for (const way of [["boolean", "choice"], ["text", "poll"], ["poll"], ["pin"], ["pin", "slide"], ["slide", "poll", "boolean", "choice"]] as const) {
    const seen: Partial<Record<QuestionType, Question>> = {};
    let q = start;
    for (const type of [...way, "order"] as const) {
      seen[q.type] = q;
      q = switchType(q, type, seen[type]);
    }
    expect(q.options, way.join()).toEqual(start.options);
    expect(q.slow).toBe(true);
    if (way.length === 1) expect(q).toEqual(start);
  }
  // What was changed on the way counts.
  const plain = { ...switchType(start, "choice"), double: false };
  expect(switchType(plain, "order", start).double).toBe(false);
});

it("knows every quiz of its own backup again", () => {
  const spot = { x: 5, y: 6, ratio: 1.5, r: 10 };
  const mine = [{ ...newQuiz(), title: "x".repeat(90), emoji: "", questions: [{ ...newQuestion("pin"), image: "data:image/png;base64,AAAA", spot }] }];
  expect(notYetIn(mine, parseQuizFile(JSON.stringify(mine)))).toEqual([]);
});

it("remembers that it was false, and that it counts double", () => {
  const statement = newQuestion("boolean");
  const untrue = { ...statement, correct: [statement.options[1]!.id] };
  expect(switchType(switchType(untrue, "poll"), "boolean", untrue)).toMatchObject({ options: untrue.options, correct: untrue.correct });
  expect(file({ double: true }).questions[0]!.double).toBe(true);
  expect(file({ type: "poll", double: true }).questions[0]!.double).toBe(false);
});

it("knows the limits of what the app can make, to the last one", () => {
  const [q] = [newQuestion()];
  const fine = (question: Partial<Question>, extra: Partial<ReturnType<typeof newQuiz>> = {}) => reasonable({ ...newQuiz(), ...extra, questions: [{ ...q!, ...question }] });
  const long = "x".repeat(64);
  const options = Array.from({ length: 6 }, (_, i) => ({ id: String(i), text: "" }));
  expect([fine({ seconds: 1 }), fine({ seconds: 600 }), fine({ seconds: 0 }), fine({ seconds: 601 })]).toEqual([true, true, false, false]);
  expect([fine({ id: long }), fine({ id: `${long}x` }), fine({}, { id: long }), fine({}, { id: `${long}x` })]).toEqual([true, false, true, false]);
  expect([fine({ options }), fine({ options: [...options, options[0]!] })]).toEqual([true, false]);
  expect([fine({ accepted: Array(200).fill("a") }), fine({ accepted: Array(201).fill("a") })]).toEqual([true, false]);
  const size = (n: number) => JSON.stringify({ ...newQuiz(), id: "q", updatedAt: 1, description: "x".repeat(n) }).length;
  const exact = (n: number) => reasonable({ ...newQuiz(), id: "q", updatedAt: 1, description: "x".repeat(500_000 - size(0) + n) });
  expect([exact(0), exact(1)]).toEqual([true, false]);
});

it("reads options that are nothing at all", () => {
  const read = parseQuizFile(JSON.stringify({ title: "T", questions: [{ type: "choice", prompt: "p", options: [null, { id: "b", text: "B" }], correct: ["b"] }] }))[0]!.questions[0]!;
  expect(read.options.map((o) => o.text)).toEqual(["", "B"]);
  expect(read.correct).toEqual([read.options[1]!.id]);
});

it("keeps the note of whoever hosts through a file and another type", () => {
  const q = { ...newQuestion(), cue: "Ask Opa" };
  expect(isBlank(q)).toBe(false);
  expect(changeType(q, "slide").cue).toBe("Ask Opa");
  expect(switchType({ ...q, cue: "Newer" }, "poll", { ...changeType(q, "poll"), cue: "Older" }).cue).toBe("Newer");
  expect(parseQuizFile(JSON.stringify({ title: "T", questions: [q] }))[0]!.questions[0]!.cue).toBe("Ask Opa");
});
