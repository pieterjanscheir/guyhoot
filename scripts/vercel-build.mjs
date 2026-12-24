/**
 * Vercel build: publishes the Convex functions first when a deploy key is set.
 * Explains a malformed key by its shape. Never prints any part of its secret.
 */
import { spawnSync } from "node:child_process";

const raw = process.env.CONVEX_DEPLOY_KEY ?? "";
// Pasting often brings along spaces, quotes or the variable name.
let key = raw.trim().replace(/^CONVEX_DEPLOY_KEY\s*=\s*/, "").replace(/^(["'])(.*)\1$/, "$2").trim();
// "prod:..." looks like a web address, so an iPhone may paste it with | as %7C.
if (!key.includes("|") && /%7C/i.test(key))
  key = key.replace(/%([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));

const run = (command, env = process.env) =>
  process.exit(spawnSync(command, { shell: true, stdio: "inherit", env }).status ?? 1);

if (!key) {
  console.warn("No CONVEX_DEPLOY_KEY: building with browser storage only, so phones cannot join.");
  run("npm run build");
}

const kind =
  /^(prod|dev|preview|project):/.exec(key)?.[1] ??
  (/^https?:/.test(key)
    ? "a web address"
    : /^[•*.\u2026]+$/.test(key)
      ? "a hidden value (dots)"
      : /^[a-z]+-[a-z]+-\d+$/.test(key)
        ? "a deployment name"
        : /^ey[A-Za-z0-9_-]+(\.|$)/.test(key)
          ? "a token, possibly only the part after the |"
          : "unknown");
const shape = `length ${key.length}, starts as: ${kind}, contains "|": ${key.includes("|") ? "yes" : "no"}`;
console.log(`CONVEX_DEPLOY_KEY: ${shape}`);

if (!key.includes("|") || kind !== "prod") {
  console.error('This is not a production deploy key. It should look like "prod:some-name-123|long-secret".');
  process.exit(1);
}
run("npx convex deploy --cmd 'npm run build'", { ...process.env, CONVEX_DEPLOY_KEY: key });
