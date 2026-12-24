import { expect, test } from "./room";

test("writing a quiz and hosting it", async ({ room }) => {
  const h = await room.open();
  await h.goto("/library");
  await h.getByRole("button", { name: "New quiz" }).click();
  await h.getByLabel("Quiz title").fill("Our quiz");
  await h.getByRole("button", { name: /Paste questions/ }).click();
  await h.getByLabel("Questions as text").fill("First?\n* yes\n- no\n\nSecond?\n~ 12 km");
  await h.getByRole("dialog").getByRole("button", { name: /^Add/ }).click();
  const list = h.getByRole("navigation", { name: "Questions" }).locator("li");
  await expect(list).toHaveCount(2);
  // Saved without a button: a refresh keeps everything.
  await expect.poll(() => h.evaluate(() => localStorage.getItem("guyhoot:quizzes") ?? "")).toContain("Second?");
  await h.reload();
  await expect(h.getByLabel("Quiz title")).toHaveValue("Our quiz");
  await expect(list).toHaveCount(2);
  await room.host(h, "Our quiz");
});

test("deleting a question and undoing it", async ({ room }) => {
  const h = await room.phone();
  await h.goto("/library");
  await h.getByRole("link", { name: "Edit" }).first().click();
  const list = h.getByRole("navigation", { name: "Questions" }).locator("li");
  await expect(list.first()).toBeVisible();
  const before = await list.allInnerTexts();
  await list.nth(1).getByRole("button").click();
  await h.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(h.getByText("Deleted:")).toBeVisible();
  await expect(list).toHaveCount(before.length - 1);
  await h.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => list.allInnerTexts()).toEqual(before);
});

test("a ready-made quiz", async ({ room }) => {
  const h = await room.phone();
  await h.goto("/library");
  await h.getByRole("button", { name: "Add Christmas Eve quiz" }).click();
  await expect(h.getByRole("heading", { name: "Christmas Eve quiz" })).toBeVisible();
  await room.host(h, "Christmas Eve quiz");
});
