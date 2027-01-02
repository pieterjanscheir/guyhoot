/**
 * A full room doing the same thing in the same instant, on a real Convex server.
 *
 *   node scripts/crowd.mjs http://127.0.0.1:3210 100
 */
import assert from "node:assert/strict";
import { ConvexHttpClient } from "convex/browser";
import { anyApi } from "convex/server";
import { ConvexError } from "convex/values";
import { patiently } from "../src/lib/patience.ts";

const [url, size] = [process.argv[2] ?? "", Number(process.argv[3] ?? 100)];
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) throw new Error("Only for a server on this machine.");

const { games, quizzes } = anyApi;
const owner = "c".repeat(48);
const host = new ConvexHttpClient(url);
/** One connection each, as phones have. */
const phones = Array.from({ length: size }, (_, i) => ({ id: i.toString(16).padStart(24, "0"), name: `Otter ${i}`, client: new ConvexHttpClient(url) }));
const game = () => host.query(games.host, { owner, pin });
const next = async () => {
  const { phase, index } = await game();
  await host.mutation(games.advance, { owner, pin, from: { phase, index } });
};
async function together(what, act) {
  const start = performance.now();
  const done = await Promise.allSettled(phones.map(act));
  const lost = done.filter((d) => d.status === "rejected");
  console.log(`${size} times ${what}: ${Math.round(performance.now() - start)} ms, ${lost.length} failed`);
  assert.equal(lost.length, 0, String(lost[0]?.reason));
}

await host.mutation(quizzes.seed, { owner });
const pin = await host.mutation(games.create, { owner, quizId: "sample-belgium" });
let tries = 0;
await together("joining", ({ id, name, client }) => patiently(() => {
  tries++;
  return client.mutation(games.join, { pin, id, name, look: { body: 0, eyes: 0, hat: 0 } });
}, (e) => !(e instanceof ConvexError)));
console.log(`${tries} tries`);
assert.equal(Object.keys((await game()).players).length, size);

await next();
await next();
const { quiz, index, phase } = await game();
assert.equal(phase, "question");
const question = quiz.questions[index];
await together("answering", ({ id, client }) => client.mutation(games.answer, { pin, playerId: id, questionId: question.id, choices: [question.options[0].id], text: "", bigHoot: false }));

// The last answer closes the question, long before its time is over.
const patience = Date.now() + 10_000;
while ((await game()).phase === "question" && Date.now() < patience) await new Promise((r) => setTimeout(r, 200));
const over = await game();
assert.equal(over.phase, "reveal");
assert.equal(Object.keys(over.answers[question.id]).length, size);
await together("looking at the result", async ({ id, client }) => {
  const stage = await client.query(games.stage, { pin });
  assert.equal(stage.playerCount, size);
  assert.ok((await client.query(games.seat, { game: stage.game, playerId: id })).me);
});
