/** Phones in a full room share one slow connection, so the way in has to stay light. */
import { gzipSync } from "node:zlib";
import { expect, test } from "./room";

const LIMIT_KB = { "/": 188, "/play/000000": 228 };

for (const [path, limit] of Object.entries(LIMIT_KB))
  test(`${path} loads at most ${limit} kB of scripts and styles`, async ({ room, browserName }) => {
    test.skip(browserName !== "chromium", "The files are the same in every browser.");
    const p = await room.phone();
    const sizes: Promise<number>[] = [];
    p.on("response", (r) => {
      if (/\.(js|css)(\?|$)/.test(r.url())) sizes.push(r.body().then((b) => gzipSync(b).length));
    });
    await p.goto(path, { waitUntil: "networkidle" });
    const kb = Math.round((await Promise.all(sizes)).reduce((a, b) => a + b, 0) / 1000);
    console.log(`${path}: ${kb} kB`);
    expect(kb).toBeGreaterThan(50);
    expect(kb).toBeLessThanOrEqual(limit);
  });
