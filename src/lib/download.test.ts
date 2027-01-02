import { expect, it } from "vitest";
import { csv } from "./download";

it("writes a table the way the spreadsheet of that language reads it", () => {
  expect(csv([["Name", 3.5], ["a \"b\"", -5]], "en")).toBe('"Name","3.5"\r\n"a ""b""","-5"');
  expect(csv([["Naam", 3.5, 1200]], "nl")).toBe('"Naam";"3,5";"1200"');
});

it("lets no name of a player run as a formula", () => {
  expect(csv([["=1+1", "@x", "-5", "a=b"]], "en")).toBe(`"'=1+1","'@x","'-5","a=b"`);
});
