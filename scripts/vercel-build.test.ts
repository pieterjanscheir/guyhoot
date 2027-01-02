import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const SECRET = "eyJzZWNyZXQiOiJ0ZXN0In0";
let bin: string;

/** `npm` and `npx` that only write down how they were called. */
beforeEach(() => {
  bin = mkdtempSync(join(tmpdir(), "otterquiz-"));
  for (const name of ["npm", "npx"]) {
    writeFileSync(join(bin, name), `#!/bin/sh\necho "${name} $* key=$CONVEX_DEPLOY_KEY" >> "${bin}/calls"\n[ "$*" = "$FAIL" ] && exit 3\nexit 0\n`);
    chmodSync(join(bin, name), 0o755);
  }
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(bin, { recursive: true });
});

function build(key: string | undefined, fail = "nothing") {
  const { CONVEX_DEPLOY_KEY: _, ...env } = process.env;
  const result = spawnSync(process.execPath, ["scripts/vercel-build.mjs"], {
    encoding: "utf8",
    env: { ...env, ...(key !== undefined && { CONVEX_DEPLOY_KEY: key }), PATH: `${bin}${delimiter}${process.env.PATH}`, FAIL: fail },
  });
  let calls: string[] = [];
  try {
    calls = readFileSync(join(bin, "calls"), "utf8").trim().split("\n");
  } catch {
    // Nothing was called.
  }
  return { status: result.status, output: result.stdout + result.stderr, calls };
}

it("checks first, without the key, and then publishes with it", () => {
  const key = `prod:happy-owl-1|${SECRET}`;
  const { status, output, calls } = build(key);
  expect(status).toBe(0);
  expect(calls).toEqual(["npm run check key=", `npx convex deploy --cmd npm run build key=${key}`]);
  expect(output).not.toContain(SECRET);
});

it("publishes nothing when a check fails", () => {
  const { status, output, calls } = build(`prod:happy-owl-1|${SECRET}`, "run check");
  expect(status).toBe(3);
  expect(calls).toHaveLength(1);
  expect(output).toContain("nothing was published");
});

it("passes on a failed deploy", () => {
  expect(build(`prod:happy-owl-1|${SECRET}`, "convex deploy --cmd npm run build").status).toBe(3);
});

it("repairs what pasting does to a key", () => {
  const key = `prod:happy-owl-1|${SECRET}`;
  for (const pasted of [` ${key}\n`, `"${key}"`, `CONVEX_DEPLOY_KEY=${key}`, `CONVEX_DEPLOY_KEY='${key}'`, `prod%3Ahappy-owl-1%7C${SECRET}`]) {
    rmSync(join(bin, "calls"), { force: true });
    expect(build(pasted).calls[1], pasted).toContain(`key=${key}`);
  }
});

it("refuses other values, says why, and never shows them", () => {
  for (const [key, why] of [[SECRET, "a token"], [`dev:happy-owl-1|${SECRET}`, "dev"], [`https://happy-owl-1.convex.cloud/${SECRET}`, "a web address"], ["••••••", "dots"], ["happy-owl-1", "a deployment name"]] as const) {
    const { status, output, calls } = build(key);
    expect(status).toBe(1);
    expect(calls).toEqual([]);
    expect(output).toContain(why);
    expect(output).not.toContain(SECRET);
  }
});

it("does not say phones cannot join when an address is set", () => {
  vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "https://happy-owl-1.convex.cloud");
  expect(build(undefined).output).not.toContain("phones cannot join");
});

it("builds for one browser when there is no key", () => {
  vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "");
  const { status, output, calls } = build(undefined);
  expect(status).toBe(0);
  expect(calls).toEqual(["npm run check key=", "npm run build key="]);
  expect(output).toContain("phones cannot join");
});
