import { expect, it } from "vitest";
import { freeName } from "./bots";

it("gives every practice otter a free name, whoever left or typed it in capitals", () => {
  expect(freeName([])).toBe("Wilma");
  expect(freeName(["WILMA"])).toBe("Otis");
  const taken: string[] = [];
  for (let i = 0; i < 15; i++) taken.push(freeName(taken));
  expect(new Set(taken).size).toBe(15);
  expect(freeName(taken.filter((n) => n !== "Otter 13"))).toBe("Otter 13");
});
