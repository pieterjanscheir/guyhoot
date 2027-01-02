import { expect, it } from "vitest";
import { amount } from "./engine";
import { answerText } from "./i18n";
import { parseAmount, readNumber } from "./number";

const read = (text: string) => parseAmount(text)?.target;

it("reads numbers the way people write them", () => {
  for (const [text, value] of [["1500", 1500], ["1.500", 1500], ["1,500", 1500], ["1 500", 1500], ["42,5", 42.5], ["42.5", 42.5], ["-3,5", -3.5], ["0,125", 0.125], ["12.500,5", 12500.5], ["1.234.567", 1234567], ["3 km", 3]] as const)
    expect(read(text), text).toBe(value);
  for (const text of ["", "-", "x", "1-2", "1.50.0", "1e6", "12.34.56"]) expect(read(text), text).toBeUndefined();
});

it("says when a number could mean two things", () => {
  expect(["1.500", "1,500", "1 500", "1.5", "1.234.567", "1.500,5"].map((text) => parseAmount(text)!.unsure)).toEqual([true, true, false, false, false, false]);
});

it("writes answers in the language of the reader", () => {
  const nl = (value: number, unit?: string) => answerText("nl", "estimate", amount(value, unit));
  expect([nl(1.5), nl(-12500.25, "km"), nl(1500, "v1.0")]).toEqual(["1,5", "-12\u202f500,25 km", "1500 v1.0"]);
  expect(answerText("en", "estimate", "1.5")).toBe("1.5");
  expect(answerText("nl", "choice", "1.5")).toBe("1.5");
  expect(answerText("nl", "boolean", "True")).toBe("Waar");
});

it("takes no number with a word it does not know, and says what else it could be", () => {
  for (const text of ["11,7 miljoen", "2k", "3 km", "", "-"]) expect(readNumber(text), text).toBeUndefined();
  expect(readNumber(" 3 KM ", "km")).toEqual({ value: 3 });
  expect(readNumber("3 m", "km")).toBeUndefined();
  expect(readNumber("1.609 km", "km ")).toEqual({ value: 1609, other: 1.609 });
  expect(readNumber(" -1,609")).toEqual({ value: -1609, other: -1.609 });
  expect(readNumber("1609")).toEqual({ value: 1609 });
});

it("reads a comma as Dutch does: never thousands", () => {
  const nl = (text: string) => { const { target, unit, unsure } = parseAmount(text, "nl")!; return [target, unit, unsure]; };
  expect(nl("1,609 km")).toEqual([1.609, "km", false]);
  expect(nl("-1,609")).toEqual([-1.609, undefined, false]);
  expect(nl("+12,500")).toEqual([12.5, undefined, false]);
  // Only this is still a question.
  expect(nl("1.609")).toEqual([1609, undefined, true]);
  expect([nl("12,500.5")[0], nl("1,234,567")[0], nl("1.234,5")[0], nl("1,6")[0]]).toEqual([12500.5, 1234567, 1234.5, 1.6]);
  expect(readNumber("1,609", "", "nl")).toEqual({ value: 1.609 });
});
