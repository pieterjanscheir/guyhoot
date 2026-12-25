/**
 * Phones and big screens stay open while a new version goes live, and games and
 * quizzes were stored by older ones. This compares the server with that of
 * another commit, and fails when something from there would no longer fit.
 *
 *   node scripts/contract.mjs origin/master
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const MODULES = ["games", "quizzes", "schema"];

/**
 * What a version takes and keeps: every function with its arguments, and every
 * table. The internal ones too, as the live version has planned some for later.
 */
async function contract(root, out) {
  await build({
    entryPoints: MODULES.map((name) => join(root, `convex/${name}.ts`)),
    bundle: true, platform: "node", format: "esm", outExtension: { ".js": ".mjs" }, outdir: out,
    nodePaths: [resolve("node_modules")], logLevel: "error",
  });
  const load = async (name) => import(pathToFileURL(join(out, `${name}.mjs`)).href);
  const functions = {};
  for (const name of MODULES.slice(0, -1))
    for (const [key, f] of Object.entries(await load(name))) if (f.isPublic || f.isInternal) functions[`${name}.${key}`] = JSON.parse(f.exportArgs());
  const { tables } = JSON.parse((await load("schema")).default.export());
  return { functions, tables: Object.fromEntries(tables.map((t) => [t.tableName, t.documentType])) };
}

/** Everything that fitted `old` and does not fit `now`. */
export function misfits(old, now, at) {
  if (now.type === "any") return [];
  if (old.type === "union") return old.value.flatMap((part) => misfits(part, now, at));
  if (now.type === "union") {
    // The one that comes closest says best what is wrong.
    const tries = now.value.map((option) => misfits(old, option, at));
    return tries.toSorted((a, b) => a.length - b.length)[0];
  }
  const plain = old.type === "literal" ? typeof old.value : old.type === "id" ? "string" : null;
  if (plain && plain === now.type) return [];
  if (old.type !== now.type) return [`${at}: was ${old.type}, is ${now.type}`];
  if (old.type === "array") return misfits(old.value, now.value, `${at}[]`);
  if (old.type === "literal") return old.value === now.value ? [] : [`${at}: no longer takes ${JSON.stringify(old.value)}`];
  if (old.type === "id") return old.tableName === now.tableName ? [] : [`${at}: points to another table`];
  if (old.type === "record") return [...misfits(old.keys, now.keys, `${at} key`), ...misfits(old.values.fieldType, now.values.fieldType, `${at} value`)];
  if (old.type !== "object") return [];
  return [
    ...Object.entries(old.value).flatMap(([key, field]) => {
      const next = now.value[key];
      if (!next) return [`${at}.${key}: is gone`];
      if (field.optional && !next.optional) return [`${at}.${key}: may no longer be absent`];
      return misfits(field.fieldType, next.fieldType, `${at}.${key}`);
    }),
    ...Object.entries(now.value).filter(([key, field]) => !field.optional && !old.value[key]).map(([key]) => `${at}.${key}: is new and has to be there`),
  ];
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const other = process.argv[2] ?? "origin/master";
  const dir = mkdtempSync(join(tmpdir(), "contract-"));
  try {
    const before = join(dir, "before");
    execFileSync("git", ["worktree", "add", "--quiet", "--detach", before, other], { stdio: "inherit" });
    const old = await contract(before, join(dir, "old"));
    const now = await contract(".", join(dir, "now"));
    const found = ["functions", "tables"].flatMap((part) =>
      Object.entries(old[part]).flatMap(([name, shape]) => (now[part][name] ? misfits(shape, now[part][name], name) : [`${name}: is gone`])));
    if (found.length) {
      console.error(`What ${other} sends or stored no longer fits:\n${found.map((line) => `  ${line}`).join("\n")}`);
      process.exitCode = 1;
    } else console.log(`Everything ${other} sends and stored still fits: ${Object.keys(old.functions).length} functions, ${Object.keys(old.tables).length} tables. What the server answers is not compared.`);
  } finally {
    execFileSync("git", ["worktree", "remove", "--force", join(dir, "before")]);
    rmSync(dir, { recursive: true, force: true });
  }
}
