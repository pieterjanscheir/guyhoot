/**
 * What one game costs in database traffic, which is what a free Convex plan runs
 * out of first: real phones that watch, on a real server that keeps count.
 *
 *   node scripts/evening.mjs http://127.0.0.1:3210 10 5
 *
 * The last number is how many megabytes it may take.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { ConvexClient } from "convex/browser";
import { anyApi } from "convex/server";

const [url = "", size = 10, limit = 5] = process.argv.slice(2).map((given, i) => (i ? Number(given) : given));
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) throw new Error("Only for a server on this machine.");

const read = new Map();
let calls = 0;
const logs = spawn("npx", ["convex", "logs", "--jsonl", "--success", "--history", "0"], { stdio: ["ignore", "pipe", "inherit"], detached: true });
createInterface({ input: logs.stdout }).on("line", (line) => {
  if (!line.startsWith("{")) return;
  const event = JSON.parse(line);
  calls++;
  const { databaseReadBytes = 0, databaseWriteBytes = 0 } = event.usageStats ?? event.usage_stats ?? {};
  read.set(event.identifier, (read.get(event.identifier) ?? 0) + databaseReadBytes + databaseWriteBytes);
});
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
await wait(5000);

const { games, quizzes } = anyApi;
const owner = "e".repeat(48);
const host = new ConvexClient(url);
await host.mutation(quizzes.seed, { owner });
const pin = await host.mutation(games.create, { owner, quizId: "sample-belgium" });
let game;
// As useHostGame does.
let answers;
host.onUpdate(games.hosted, { owner, pin }, (now) => {
  game = now;
  const question = now.phase === "finished" ? undefined : now.quiz.questions[now.index]?.id ?? "";
  if (answers?.question === question) return;
  answers?.stop();
  answers = { question, stop: host.onUpdate(games.given, { owner, pin, question }, () => {}) };
});
const until = async (what, seconds = 15) => {
  for (const end = Date.now() + seconds * 1000; !what(); await wait(20)) assert.ok(Date.now() < end, `still ${game?.phase} at question ${game?.index}`);
};
const phones = [];
for (let i = 0; i < size; i++) {
  const id = i.toString(16).padStart(24, "e");
  const client = new ConvexClient(url);
  await client.mutation(games.join, { pin, id, name: `Otter ${i}`, look: { body: 0, eyes: 0, hat: 0 } });
  // As usePlayerGame does.
  let seated = false;
  client.onUpdate(games.stage, { pin }, (stage) => {
    if (!seated) client.onUpdate(games.seat, { game: stage.game, playerId: id }, () => {});
    seated = true;
  });
  phones.push({ id, client });
}
let asked = 0;
await until(() => game);
while (game.phase !== "finished") {
  const { phase, index } = game;
  await host.mutation(games.advance, { owner, pin, from: { phase, index } });
  await until(() => game.phase !== phase || game.index !== index);
  if (game.phase !== "question") continue;
  asked++;
  const q = game.quiz.questions[game.index];
  // Nobody answers in the order they came in.
  for (const { id, client } of phones.toSorted(() => Math.random() - 0.5)) {
    await client.mutation(games.answer, { pin, playerId: id, questionId: q.id, choices: q.type === "order" ? q.options.map((o) => o.id) : q.options.slice(0, 1).map((o) => o.id), text: q.options.length ? "" : "12", bigHoot: false });
    await wait(50);
  }
  await until(() => game.phase === "reveal");
}
await wait(3000);
process.kill(-logs.pid);
const total = [...read.values()].reduce((a, b) => a + b, 0);
for (const [name, bytes] of [...read].sort((a, b) => b[1] - a[1])) console.log(`${name}: ${Math.round(bytes / 1024)} kB`);
const used = total / 1024 / 1024;
console.log(`${size} phones, ${asked} questions, ${calls} calls: ${used.toFixed(2)} MB`);
assert.ok(used > 0.5, "The server no longer says what it reads.");
assert.ok(used < limit, `More than ${limit} MB.`);
await Promise.all([host, ...phones.map((p) => p.client)].map((client) => client.close()));
process.exit(0);
