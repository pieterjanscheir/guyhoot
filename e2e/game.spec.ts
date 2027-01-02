import { accessible, end, expect, fits, rules, start, test, write } from "./room";

const BELGIUM = "Belgium, more or less";

test("a game, the final screen and the next game", async ({ room }) => {
  const h = await room.open();
  const pin = await room.host(h, BELGIUM);
  const ann = await room.join(pin, "Ann");
  const bo = await room.join(pin, "Bo");
  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();
  await ann.getByRole("button", { name: "Three" }).click();
  await bo.getByRole("button", { name: "Two" }).click();
  await expect(ann.getByText("Spot on")).toBeVisible();
  await expect(bo.getByText("Not this time")).toBeVisible();
  await end(h);
  await expect(h.getByText("takes the crown")).toBeVisible();
  await expect(ann.getByText("1st")).toBeVisible();
  // Who said what, per question.
  await h.getByText("How many official languages does Belgium have?").click();
  await expect(h.getByText("Three ✓ Ann")).toBeVisible();
  await expect(h.getByText("Two Bo")).toBeVisible();

  await h.getByRole("button", { name: "Play again" }).click();
  await ann.getByRole("button", { name: "Join the next game" }).click();
  await expect(ann.getByText("You’re in, Ann")).toBeVisible();
  expect(ann.url()).not.toContain(pin);
  await expect(h.getByText("1 otter in the water")).toBeVisible();
  await start(h);
  await end(h);
  const night = h.getByRole("region", { name: "The whole evening" });
  await expect(night.getByText("2 games added up")).toBeVisible();
  await expect(night.getByRole("listitem")).toHaveText([/^1Ann\d+$/, /^2Bo1 game0$/]);
  await accessible(h, "the whole evening");
});

test("an answer that was not sent yet goes along when the host closes early", async ({ room }) => {
  const h = await room.open();
  await write(h, "Early", "Which two?\n* One\n* Two\n- Three\n\nWhich bird?\n= owl");
  const pin = await room.host(h, "Early");
  const ann = await room.join(pin, "Ann");
  await room.join(pin, "Bo");
  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();
  await ann.getByRole("button", { name: "One" }).click();
  await ann.getByRole("button", { name: "Two" }).click();
  await h.getByRole("button", { name: "Close question" }).click();
  await expect(ann.getByText("Right", { exact: false }).first()).toBeVisible();
  await expect(ann.getByText(/^\+\d+/)).toBeVisible();
  await h.getByRole("button", { name: "Standings" }).click();
  await h.getByRole("button", { name: "Next question" }).click();
  await expect(ann.getByText("Get ready…")).toBeVisible();
  await h.getByRole("button", { name: "Skip ahead" }).click();
  await ann.getByLabel("Your answer").fill("owl");
  // Out of the game by accident, and back over the front page.
  await h.getByRole("button", { name: "Close question" }).click();
  await expect(ann.getByText(/^\+\d+/)).toBeVisible();
  await ann.goto("/");
  await ann.getByRole("link", { name: "Back to game" }).click();
  await expect(ann.getByText(/^\+\d+/)).toBeVisible();
});

for (const [width, height, options] of [[740, 360, 4], [360, 640, 6], [667, 375, 6]] as const)
  test(`${options} answers fit a phone of ${width} by ${height}`, async ({ room }) => {
    const h = await room.open();
    const answers = ["* Antwerpen", "- Brussel", "* Gent", "- Oostende", "- Leuven", "- Mechelen"].slice(0, options);
    await write(h, "Fits", `Which cities have a real port?\n${answers.join("\n")}`);
    const ann = await room.join(await room.host(h, "Fits"), "Ann");
    await ann.setViewportSize({ width, height });
    await start(h);
    await h.getByRole("button", { name: "Skip ahead" }).click();
    const send = (await ann.getByRole("button", { name: "Send" }).boundingBox())!;
    const last = (await ann.getByRole("button", { name: answers.at(-1)!.slice(2) }).boundingBox())!;
    expect(send.y + send.height).toBeLessThanOrEqual(height);
    expect(last.y + last.height).toBeLessThanOrEqual(send.y);
  });

test("autopilot moves on without another click", async ({ room }) => {
  test.setTimeout(60_000);
  const h = await room.open();
  const pin = await room.host(h, BELGIUM);
  const ann = await room.join(pin, "Ann");
  await h.getByRole("button", { name: "Autopilot off" }).click();
  await start(h);
  await expect(ann.getByText("Question 1 of")).toBeVisible();
  await expect(ann.getByRole("button", { name: "Three" })).toBeVisible({ timeout: 15_000 });
  await ann.getByRole("button", { name: "Three" }).click();
  await expect(ann.getByText("Spot on")).toBeVisible();
  await expect(ann.getByText("Question 2 of")).toBeVisible({ timeout: 30_000 });
});

test("a phone that refreshes, or closes its tab, keeps its seat", async ({ room }) => {
  const h = await room.open();
  const pin = await room.host(h, BELGIUM);
  const ann = await room.join(pin, "Ann");
  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();
  await ann.reload();
  await ann.getByRole("button", { name: "Three" }).click();
  await expect(ann.getByText("Spot on")).toBeVisible();
  await ann.close();
  const again = await room.phone();
  await again.goto(`/play/${pin}`);
  await again.getByRole("button", { name: "Carry on as Ann" }).click();
  await expect(again.getByText("Spot on")).toBeVisible();
});

test("a host who refreshes carries on, and can use a clicker", async ({ room }) => {
  const h = await room.open();
  const pin = await room.host(h, BELGIUM);
  const ann = await room.join(pin, "Ann");
  await start(h);
  await expect(h.getByRole("button", { name: "Skip ahead" })).toBeVisible();
  await h.reload();
  await expect(h.getByRole("button", { name: "Skip ahead" })).toBeVisible();
  await h.keyboard.press("PageDown");
  await ann.getByRole("button", { name: "Three" }).click();
  // Enabled only a moment after the answer came by itself.
  await expect(h.getByRole("button", { name: "Standings" })).toBeEnabled();
  await h.keyboard.press("ArrowRight");
  await expect(h.getByRole("button", { name: "Standings" })).toHaveCount(0);
});

test("a lobby the host leaves, and returns to", async ({ room }) => {
  const h = await room.open();
  const first = await room.host(h, BELGIUM);
  const ann = await room.join(first, "Ann");
  const bo = await room.join(first, "Bo");
  const second = await room.host(h, "Winter night quiz");
  await bo.getByRole("button", { name: "Join the next game" }).click();
  await bo.waitForURL(`**/play/${second}`);
  await h.goto(`/host/${first}`);
  await start(h);
  await expect(ann.getByText("Question 1 of")).toBeVisible();
  await bo.getByRole("button", { name: "Join the next game" }).click();
  await bo.waitForURL(`**/play/${first}`);
});

test("rounds prepared in advance", async ({ room }) => {
  const h = await room.open();
  const first = await room.host(h, BELGIUM);
  const second = await room.host(h, "Winter night quiz");
  await room.host(h, "Things developers argue about");
  const ann = await room.join(first, "Ann");
  await expect(ann.getByRole("button", { name: "Join the next game" })).toHaveCount(0);
  await h.goto(`/host/${first}`);
  await start(h);
  await end(h);
  await ann.getByRole("button", { name: "Join the next game" }).click();
  await ann.waitForURL(`**/play/${second}`);
  await expect(ann.getByText("You’re in, Ann")).toBeVisible();
});

test("starting another game while one still runs", async ({ room }) => {
  const h = await room.open();
  await room.host(h, BELGIUM);
  const ann = await room.join(h.url().split("/").pop()!, "Ann");
  await start(h);
  await expect(ann.getByText("Question 1 of")).toBeVisible();
  const second = await room.host(h, "Winter night quiz");
  await expect(h.getByText("is still going, with 1 otter")).toBeVisible();
  await accessible(h, "a lobby while another game runs");
  await h.getByRole("button", { name: "Stop it and bring everyone here" }).click();
  await expect(h.getByText("is still going")).toHaveCount(0);
  await ann.getByRole("button", { name: "Join the next game" }).click();
  await ann.waitForURL(`**/play/${second}`);
});

test("names that are taken, leaving, and closing the door", async ({ room }) => {
  const h = await room.open();
  const pin = await room.host(h, BELGIUM);
  const ann = await room.join(pin, "Ann");
  const twin = await room.phone();
  await twin.goto(`/play/${pin}`);
  await twin.getByLabel("Your name").fill("ann");
  await twin.getByRole("button", { name: "Take a seat" }).click();
  await expect(twin.getByText("already has that name")).toBeVisible();
  await ann.getByRole("button", { name: "Leave the game" }).click();
  await expect(h.getByText("0 otters in the water")).toBeVisible();
  await h.getByRole("button", { name: "Close the door" }).click();
  await expect(ann.getByText("closed the door")).toBeVisible();
});

test("the big screen says who was first", async ({ room }) => {
  const h = await room.open();
  await write(h, "Race", "One?\n* yes\n- no");
  const pin = await room.host(h, "Race");
  const [ann, bo] = [await room.join(pin, "Ann"), await room.join(pin, "Bo")];
  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();
  await bo.getByRole("button", { name: "yes" }).click();
  await expect(h.getByText("was first")).toHaveCount(0);
  await ann.getByRole("button", { name: "yes" }).click();
  await expect(h.getByText(/^⚡ Bo was first, in \d+\.\d s$/)).toBeVisible();
});

test("tapping on and on does not end the game", async ({ room }) => {
  const h = await room.open({ width: 820, height: 1180 });
  await room.join(await room.host(h, BELGIUM), "Ann");
  await h.getByRole("button", { name: "Start" }).click();
  const box = (await h.getByRole("button", { name: "Skip ahead" }).boundingBox())!;
  for (let i = 0; i < 4; i++) {
    await h.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await h.waitForTimeout(200);
  }
  await expect(h.getByText("Question 1 of")).toBeVisible();
});

test("teams and shuffle", async ({ room }) => {
  const h = await room.open();
  const pin = await room.host(h, BELGIUM);
  const ann = await room.join(pin, "Ann");
  await h.getByLabel("Play in teams").selectOption("3");
  await ann.getByRole("button", { name: /Starfish/ }).click();
  await expect(ann.locator("[aria-pressed=true]", { hasText: "Starfish" })).toBeVisible();
  // The big screen can do that too, for a child who does not find it.
  await h.getByRole("button", { name: "Ann: remove, or change team" }).dblclick();
  await accessible(h, "moving someone to another team");
  await h.getByRole("button", { name: "Move Ann to team Shell" }).click();
  await expect(ann.locator("[aria-pressed=true]", { hasText: "Shell" })).toBeVisible();
  await rules(h);
  await h.getByRole("button", { name: "Shuffle" }).click();
  await expect(h.getByText("Shuffled")).toBeVisible();
  await h.getByRole("button", { name: "Speed counts" }).click();
  await expect(h.getByRole("button", { name: "Speed does not count" })).toBeVisible();
  await h.getByRole("button", { name: "Normal time" }).click();
  await expect(h.getByRole("button", { name: "Double time" })).toBeVisible();
  await accessible(h, "the rules in the lobby");
  await rules(h);
  // Out of the way, but what was chosen stays in sight.
  await expect(h.getByText("Shuffled ✓ · Speed does not count · Double time")).toBeVisible();
  // Another round goes by the same rules.
  await start(h);
  await end(h);
  await h.getByRole("button", { name: "Play again" }).click();
  await h.waitForURL((url) => !url.pathname.endsWith(pin));
  await expect(h.getByText("Shuffled ✓ · Speed does not count · Double time")).toBeVisible();
  await expect(h.getByLabel("Play in teams")).toHaveValue("3");
  // Everyone goes back to their own team.
  await ann.getByRole("button", { name: "Join the next game" }).click();
  await expect(ann.locator("[aria-pressed=true]", { hasText: "Shell" })).toBeVisible();
});

test("a question that turns out to be wrong", async ({ room }) => {
  const h = await room.open();
  await write(h, "Oops", "First?\n* yes\n- no\n\nSecond?\n* yes\n- no");
  const ann = await room.join(await room.host(h, "Oops"), "Ann");
  await start(h);
  await ann.getByRole("button", { name: "Use your Big Splash" }).click();
  await ann.getByRole("button", { name: "yes" }).click();
  await expect(ann.getByText("Spot on")).toBeVisible();
  await h.getByRole("button", { name: "Does not count" }).click();
  await h.getByRole("button", { name: "Take it out?" }).click();
  await expect(h.getByText("Everyone is back where they were.")).toBeVisible();
  await accessible(h, "a question that does not count");
  await expect(ann.getByRole("heading", { name: "This question does not count" })).toBeVisible();
  await expect(ann.getByText("0 🐚")).toBeVisible();
  await h.getByRole("button", { name: "Count it after all" }).click();
  await expect(ann.getByText("Spot on")).toBeVisible();
  await h.getByRole("button", { name: "Does not count" }).click();
  await h.getByRole("button", { name: "Take it out?" }).click();
  await h.getByRole("button", { name: "Standings" }).click();
  await h.getByRole("button", { name: "Next question" }).click();
  // The Big Splash is there again.
  await expect(ann.getByRole("button", { name: "Use your Big Splash" })).toBeVisible();
  await end(h);
  await expect(h.getByText("This question does not count")).toBeVisible();
});

test("everyone together against the quiz", async ({ room }) => {
  const h = await room.open();
  await write(h, "Us", "First?\n* yes\n- no\n\nSecond?\n* yes\n- no");
  const pin = await room.host(h, "Us");
  const ann = await room.join(pin, "Ann");
  const bo = await room.join(pin, "Bo");
  await h.getByLabel("Play in teams").selectOption("All together");
  await start(h);
  await ann.getByRole("button", { name: "yes" }).click();
  await bo.getByRole("button", { name: "no" }).click();
  await expect(bo.getByText("All together: 1 of 2 right")).toBeVisible();
  await expect(bo.getByText("You are")).toHaveCount(0);
  await h.getByRole("button", { name: "Standings" }).click();
  await expect(h.getByRole("img", { name: "1 of 3 stars" })).toBeVisible();
  await accessible(h, "the score of the room");
  await h.getByRole("button", { name: "Next question" }).click();
  await ann.getByRole("button", { name: "yes" }).click();
  await bo.getByRole("button", { name: "yes" }).click();
  await expect(h.getByText("✓ Right")).toBeVisible();
  await end(h);
  await expect(h.getByRole("heading", { name: "What a strong team of otters" })).toBeVisible();
  await expect(h.getByText("takes the crown")).toHaveCount(0);
  await accessible(h, "the end, together");
  await expect(ann.getByRole("img", { name: "2 of 3 stars" })).toBeVisible();
  await accessible(ann, "the end on a phone, together");
  await h.getByRole("button", { name: "Play again" }).click();
  await h.waitForURL((url) => !url.pathname.endsWith(pin));
  await expect(h.getByLabel("Play in teams")).toHaveValue("1");
});

test("joining from the front page, and a PIN that does not exist", async ({ room }) => {
  const h = await room.open();
  const pin = await room.host(h, BELGIUM);
  const p = await room.phone();
  await p.goto("/");
  const join = p.getByRole("button", { name: "Join the game" });
  // In view at once, also on a small phone.
  await p.setViewportSize({ width: 360, height: 560 });
  await expect(join).toBeInViewport({ ratio: 1 });
  await expect(join).toBeDisabled();
  await p.getByLabel("Got a PIN?").fill(`${pin.slice(0, 3)} ${pin.slice(3)}`);
  await join.click();
  await expect(p.getByLabel("Your name")).toBeVisible();
  await p.goto("/play/000000");
  await expect(p.getByText("No game with that PIN")).toBeVisible();
});

test("a PIN typed before the page has finished loading", async ({ room }) => {
  const p = await room.phone();
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await p.route("**/*.js*", async (route) => {
    await held;
    await route.continue();
  });
  await p.goto("/", { waitUntil: "commit" });
  await p.getByLabel("Got a PIN?").fill("123456");
  release();
  await expect(p.getByRole("button", { name: "Join the game" })).toBeEnabled();
  await expect(p.getByLabel("Got a PIN?")).toHaveValue("123456");
});

test("music is a choice that stays, and the app can be installed", async ({ room }) => {
  const h = await room.open();
  await room.host(h, BELGIUM);
  await h.getByRole("button", { name: "Music off" }).click();
  await h.reload();
  await expect(h.getByRole("button", { name: "Music on" })).toBeVisible();
  await h.getByRole("button", { name: "Sound on" }).click();
  await expect(h.getByRole("button", { name: /Music/ })).toHaveCount(0);
  const manifest = await (await h.request.get("/manifest.webmanifest")).json();
  for (const icon of manifest.icons) {
    const response = await h.request.get(icon.src);
    expect(response.headers()["content-type"], icon.src).toContain(icon.type);
  }
});

test("reactions from a phone fly over the big screen", async ({ room }) => {
  const h = await room.open();
  const pin = await room.host(h, "Belgium");
  const p = await room.join(pin, "Ann");
  const flying = h.locator("[data-cheers]");
  await p.getByRole("button", { name: "Applause" }).click();
  await expect(flying).toContainText("👏");
  await expect(flying).toContainText("Ann");
  // A second one right away does not count.
  await p.getByRole("button", { name: "Heart" }).click();
  await expect(flying).toBeEmpty();
  await p.getByRole("button", { name: "Heart" }).click();
  await expect(flying).toContainText("❤️");
  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();
  await expect(p.getByRole("button", { name: "Applause" })).toHaveCount(0);
});

test("an empty battery: carrying on with another phone", async ({ room }) => {
  const h = await room.open();
  await write(h, "Battery", "One?\n* yes\n- no\n\nTwo?\n* yes\n- no");
  const pin = await room.host(h, "Battery");
  const ann = await room.join(pin, "Ann");
  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();
  await ann.getByRole("button", { name: "yes" }).click();
  await expect(ann.getByText("Spot on")).toBeVisible();
  await h.getByRole("button", { name: "let someone in, or out" }).click();
  const dialog = h.getByRole("dialog", { name: "Who is in" });
  await dialog.getByRole("button", { name: "Other phone for Ann" }).click();
  await h.setViewportSize({ width: 360, height: 700 });
  const box = (await dialog.boundingBox())!;
  for (const item of await dialog.locator("button, p, a, li").all()) {
    const { x, width } = (await item.boundingBox())!;
    expect(x + width, (await item.textContent()) ?? "").toBeLessThanOrEqual(box.x + box.width);
  }
  await h.setViewportSize({ width: 1280, height: 720 });
  await expect(dialog.getByText("The shells come along")).toBeVisible();
  await accessible(h, "a seat for another phone");
  const link = await dialog.getByRole("link").getAttribute("href");
  const other = await room.phone();
  // Also when that phone already stood in front of the door.
  await other.goto(`/play/${pin}`);
  await expect(other.getByRole("button", { name: "Take a seat" })).toBeVisible();
  await other.goto(link!);
  await expect(other.getByText("Spot on")).toBeVisible();
  expect(new URL(other.url()).hash).toBe("");
  await other.reload();
  await expect(other.getByText("Spot on")).toBeVisible();
  // The old phone is out, and the code is worth nothing any more.
  await expect(ann.getByText("You are no longer in this game.")).toBeVisible();
  await expect(dialog.getByRole("link")).toHaveAttribute("href", new RegExp(`/play/${pin}$`));
  const third = await room.phone();
  await third.goto(link!);
  await expect(third.getByText("This code was already used")).toBeVisible();
  await third.getByRole("button", { name: "Join as someone else" }).click();
  await expect(third.getByRole("button", { name: "Take a seat" })).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();
  await h.getByRole("button", { name: "Standings" }).click();
  await h.getByRole("button", { name: /Next/ }).click();
  await h.getByRole("button", { name: "Skip ahead" }).click();
  await other.getByRole("button", { name: "yes" }).click();
  await expect(other.getByText("Spot on")).toBeVisible();
  await h.getByRole("button", { name: "Final results" }).click();
  await expect(other.getByText(/and 2 right answers, among 1 otter/)).toBeVisible();
});

test("someone who comes late, and someone who has to go", async ({ room }) => {
  const h = await room.open();
  const pin = await room.host(h, BELGIUM);
  const ann = await room.join(pin, "Ann");
  await start(h);
  await h.getByRole("button", { name: "let someone in, or out" }).click();
  const dialog = h.getByRole("dialog", { name: "Who is in" });
  await expect(dialog.getByRole("img", { name: "QR code to join" })).toBeVisible();
  await accessible(h, "who is in");
  const bob = await room.phone();
  await bob.goto(`/play/${pin}`);
  await bob.getByLabel("Your name").fill("Bob");
  await bob.getByRole("button", { name: "Take a seat" }).click();
  await expect(dialog.getByRole("listitem")).toHaveText([/Ann/, /Bob/]);
  await dialog.getByRole("button", { name: "Remove Ann" }).click();
  await dialog.getByRole("button", { name: "Sure?" }).click();
  await expect(dialog.getByRole("listitem")).toHaveText([/Bob/]);
  await expect(ann.getByText("You are no longer in this game.")).toBeVisible();
  await dialog.getByRole("button", { name: "Close the door" }).click();
  await expect(dialog.getByText("nobody new can come in")).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toHaveCount(0);
});

test("the host's phone as a remote control", async ({ room }) => {
  const h = await room.open();
  const pin = await room.host(h, BELGIUM);
  await room.join(pin, "Ann");
  await h.getByRole("button", { name: "Remote control" }).click();
  const dialog = h.getByRole("dialog", { name: "Remote control" });
  const link = (await dialog.getByRole("link", { name: "Open the remote control" }).getAttribute("href"))!;
  await accessible(h, "remote control code");
  // A clicker must not start the game behind the dialog.
  await h.keyboard.press("PageDown");
  await expect(h.getByText("Question 1 of")).toHaveCount(0);
  const stray = await room.phone();
  await stray.goto(`/remote/${pin}`);
  await expect(stray.getByText("This phone is not the remote control")).toBeVisible();
  const p = await room.phone();
  await p.goto(link);
  await expect(dialog.getByRole("status")).toContainText("Your phone is connected");
  await dialog.getByRole("button", { name: "Done" }).click();
  // The code is gone from the address bar, and a refresh keeps working.
  await expect(p).toHaveURL(new RegExp(`/remote/${pin}$`));
  await p.reload();
  // Preparing another round does not take the phone away from this one.
  const other = await room.open();
  const second = await room.host(other, "Winter night quiz");
  await expect(p.getByRole("link", { name: "Go to the other game" })).toHaveAttribute("href", `/remote/${second}`);
  await p.getByRole("button", { name: "Start" }).click();
  await expect(h.getByText("Question 1 of")).toBeVisible();
  await p.getByRole("button", { name: "Skip ahead" }).click();
  await expect(p.getByText("0 of 1 answered")).toBeVisible();
  await p.getByRole("button", { name: "+10 seconds" }).click();
  await accessible(p, "remote control");
  await p.getByRole("button", { name: "Close question" }).click();
  await p.getByRole("button", { name: "Standings" }).click();
  await p.getByRole("button", { name: "Next question" }).click();
  await expect(h.getByText("Question 2 of")).toBeVisible();
  await end(p);
  // It goes along to the round that was ready, and from there to what the host opens instead.
  await p.waitForURL(`**/remote/${second}`);
  await expect(p.getByRole("button", { name: "Start" })).toBeDisabled();
  await h.getByRole("button", { name: "Play again" }).click();
  await h.waitForURL((url) => !url.pathname.endsWith(pin));
  const third = h.url().split("/").pop()!;
  await p.getByRole("link", { name: "Go to the other game" }).click();
  await p.waitForURL(`**/remote/${third}`);
});

test("the big screen reads aloud", async ({ room }) => {
  const h = await room.open();
  // The machines that run this have no voices.
  await h.addInitScript(() => {
    const said: string[] = [];
    Object.assign(window, { said });
    // Browsers differ in what counts as touched after a refresh.
    const touched = { hasBeenActive: false };
    Object.defineProperty(navigator, "userActivation", { value: touched });
    window.addEventListener("pointerdown", () => { touched.hasBeenActive = true; }, true);
    Object.defineProperty(window, "speechSynthesis", { value: { getVoices: () => [], cancel: () => said.push("-"), speak: (u: { text: string }) => said.push(u.text) } });
    Object.defineProperty(window, "SpeechSynthesisUtterance", { value: class { constructor(public text: string) {} } });
  });
  const said = () => h.evaluate(() => (window as unknown as { said: string[] }).said.filter((x) => x !== " ").join("|"));
  const pin = await room.host(h, BELGIUM);
  const ann = await room.join(pin, "Ann");
  await h.getByRole("button", { name: "Not reading aloud" }).click();
  // Said during the tap itself, or an iPad stays silent for good.
  await expect.poll(said).toMatch(/Reading aloud$/);
  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();
  await expect.poll(said).toMatch(/-\|How many official languages does Belgium have\?\|One\|Two\|Three\|Four$/);
  await ann.getByRole("button", { name: "Three" }).click();
  await expect.poll(said).toMatch(/Four\|-\|Right answer: Three\|Dutch, French and German\.$/);
  await h.getByRole("button", { name: "Reading aloud", exact: true }).click();
  await expect.poll(said).toMatch(/German\.\|-$/);

  // After a refresh a browser is silent until a tap, so it asks for one.
  await h.getByRole("button", { name: "Not reading aloud" }).click();
  await h.reload();
  const tap = h.getByRole("button", { name: "Tap to hear the voice" });
  await expect(tap).toBeVisible();
  expect(await said()).not.toContain("Right answer");
  await tap.click();
  await expect.poll(said).toMatch(/Right answer: Three\|Dutch, French and German\.$/);
  await expect(tap).toHaveCount(0);
});

test("a typed answer that was right after all", async ({ room }) => {
  const h = await room.open();
  await write(h, "Coast", "Where does the tram start?\n= De Panne");
  const pin = await room.host(h, "Coast");
  const ann = await room.join(pin, "Ann");
  const bo = await room.join(pin, "Bo");
  await start(h);
  for (const [phone, text] of [[ann, "Adinkerke"], [bo, "Paris"]] as const) {
    await phone.getByLabel("Your answer").fill(text);
    await phone.getByRole("button", { name: "Send" }).click();
  }
  await expect(ann.getByText("Not this time")).toBeVisible();
  await accessible(h, "typed answers");
  await expect(h.getByRole("button", { name: "Count “Adinkerke” as right" })).toBeVisible();
  await h.getByRole("button", { name: "Remote control" }).click();
  const link = (await h.getByRole("link", { name: "Open the remote control" }).getAttribute("href"))!;
  const remote = await room.phone();
  await remote.goto(link);
  await h.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await remote.getByRole("button", { name: "Count “Adinkerke” as right" }).click();
  await accessible(remote, "remote control with typed answers");
  await remote.getByRole("button", { name: "Count as right?" }).click();
  await expect(ann.getByText("Spot on")).toBeVisible();
  await expect(bo.getByText("Not this time")).toBeVisible();
  await expect(h.getByText("1 got it")).toBeVisible();
  await accessible(h, "an answer counted as right");
  await accessible(remote, "remote control with an answer counted as right");
  const undo = { name: "Do not count “Adinkerke” after all" };
  await expect(remote.getByRole("button", undo)).toBeVisible();
  await h.getByRole("button", undo).click();
  await expect(ann.getByText("Not this time")).toBeVisible();
  await expect(remote.getByRole("button", undo)).toHaveCount(0);
  await h.getByRole("button", { name: "Count “Adinkerke” as right" }).click();
  await h.getByRole("button", { name: "Count as right?" }).click();
  await expect(ann.getByText("Spot on")).toBeVisible();
  await expect(h.getByRole("list", { name: "Other answers" }).getByRole("listitem")).toHaveCount(1);
  await h.getByRole("button", { name: "Final results" }).click();
  const keep = h.getByRole("button", { name: "Keep “Adinkerke” in the quiz" });
  await keep.click();
  await expect(keep).toHaveCount(0);
  await h.goto("/library");
  await h.getByRole("listitem").filter({ hasText: "Coast" }).first().getByRole("link", { name: "Edit" }).click();
  await expect(h.getByLabel("Accepted answer 2")).toHaveValue("Adinkerke");
});

test("the big screen says who the room is waiting for", async ({ room }) => {
  const h = await room.open();
  const pin = await room.host(h, BELGIUM);
  const [ann, bo, cas] = [await room.join(pin, "Ann"), await room.join(pin, "Bo"), await room.join(pin, "Cas")];
  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();
  const answer = (p: typeof ann) => p.locator("form button").first().click();
  await answer(ann);
  await expect(h.getByText("1 of 3 in")).toBeVisible();
  await expect(h.getByText("Waiting for")).toHaveCount(0);
  await answer(bo);
  await expect(h.getByText("Waiting for Cas")).toBeVisible();
  const [note, first] = [await h.getByText("Waiting for Cas").boundingBox(), await h.locator("main li").first().boundingBox()];
  expect(note!.y + note!.height).toBeLessThanOrEqual(first!.y + 1);
  await accessible(h, "waiting for someone");
  await answer(cas);
  await expect(h.getByText("Waiting for")).toHaveCount(0);
});

test("a whole round with only the keyboard, and everything read out on the phone", async ({ room }) => {
  const h = await room.open();
  await write(h, "Keys", "# Welcome\n\nOne?\n* yes\n- no\n\n# Break\n\nTwo?\n= owl");
  const pin = await room.host(h, "Keys");
  const p = await room.join(pin, "Ann");
  const heading = (name: string | RegExp) => p.getByRole("heading", { level: 1, name });
  await expect(heading("You’re in, Ann")).toBeFocused();
  const press = async (name: string) => {
    await h.getByRole("button", { name, exact: true }).focus();
    await h.keyboard.press("Enter");
  };
  const main = h.locator("[data-next]");
  await press("Start");
  await expect(main).toBeFocused();
  // The same button each time, and never lost in between.
  await expect(heading("Welcome")).toBeFocused();
  await h.keyboard.press("Enter");
  await expect(heading("One?")).toBeFocused();
  await expect(main).toBeFocused();
  await h.keyboard.press("Enter");
  await expect(p.getByRole("button", { name: "yes" })).toBeVisible();
  await expect(heading("One?")).toBeFocused();
  await press("+10 seconds");
  await expect(h.getByRole("button", { name: "+10 seconds" })).toBeFocused();
  await p.getByRole("button", { name: "yes" }).click();
  // That button went away with the question.
  await expect(main).toBeFocused();
  await expect(heading("Spot on")).toBeFocused();
  // The list of players stays open, also when the game moves on to a slide and back.
  const list = h.getByRole("dialog", { name: "Who is in" });
  const code = h.getByRole("button", { name: /let someone in, or out/ });
  await code.focus();
  await h.keyboard.press("Enter");
  await expect(list).toBeVisible();
  await list.getByRole("button", { name: "Done" }).focus();
  await h.keyboard.press("Enter");
  await expect(list).toBeHidden();
  await expect(code).toBeFocused();
  // After a mouse the space bar moves the game on instead.
  await code.click();
  await list.getByRole("button", { name: "Done" }).click();
  await expect(list).toBeHidden();
  await expect(h.getByRole("button", { name: "Standings" })).toBeEnabled();
  await h.keyboard.press(" ");
  await expect(h.getByRole("button", { name: "Next question" })).toBeVisible();
  await expect(list).toBeHidden();
  await code.click();
  await h.evaluate(() => document.querySelector<HTMLElement>("[data-next]")!.click());
  await expect(h.getByRole("heading", { name: "Break" })).toBeVisible();
  await expect(list).toBeVisible();
});

test("a key held down moves on once, and a clicker starts the game after choosing the teams", async ({ room }) => {
  const h = await room.open();
  await write(h, "Held", "One?\n* yes\n- no\n\nTwo?\n* yes\n- no");
  const pin = await room.host(h, "Held");
  await room.join(pin, "Ann");
  // The arrow of a clicker, after the list was used with the mouse.
  const teams = h.getByLabel("Play in teams");
  await h.getByText("1 otter in the water").click();
  await teams.selectOption("2");
  await expect(teams).toHaveValue("2");
  await h.keyboard.press("ArrowRight");
  const main = h.locator("[data-next]");
  await expect(main).toHaveText("Skip ahead");
  await main.focus();
  // A second press without letting go is what a browser calls a repeat.
  for (let i = 0; i < 12; i++) {
    await h.keyboard.down("Enter");
    await h.waitForTimeout(40);
  }
  await h.keyboard.up("Enter");
  await expect(main).toHaveText("Close question");
  await expect(main).toBeFocused();
});

test("with only a keyboard the focus stays where something was, and nothing skips ahead", async ({ room }) => {
  const h = await room.open();
  await write(h, "Keys", "One?\n= owl\n\nTwo?\n= owl");
  const pin = await room.host(h, "Keys");
  const ann = await room.join(pin, "Ann");
  await room.join(pin, "Bo");
  const press = async (name: string) => {
    const button = h.getByRole("button", { name, exact: true });
    await expect(button).toBeEnabled();
    await button.focus();
    await h.keyboard.press("Enter");
  };
  // The arrows choose in the list, and do not leave it halfway.
  const teams = h.getByLabel("Play in teams");
  await teams.focus();
  await h.keyboard.press("ArrowDown");
  await expect(teams).toHaveValue("1");
  await h.keyboard.press("ArrowDown");
  await expect(teams).toHaveValue("2");
  await expect(teams).toBeFocused();
  await press("Bo: remove, or change team");
  await press("Remove Bo?");
  await expect(h.getByText("1 otter in the water")).toBeVisible();
  await expect(h.getByRole("button", { name: "Ann: remove, or change team" })).toBeFocused();
  await press("Start");
  await press("Skip ahead");
  await ann.getByLabel("Your answer").fill("oehoe");
  await ann.getByRole("button", { name: "Send" }).click();
  await press("Does not count");
  await press("Take it out?");
  await expect(h.getByRole("button", { name: "Count it after all" })).toBeFocused();
  await h.keyboard.press("Enter");
  await expect(h.getByRole("button", { name: "Does not count" })).toBeFocused();
  await expect(h.getByRole("heading", { name: "One?" })).toBeVisible();
});

test("a tap that was meant for the previous step does not skip the answer", async ({ room }) => {
  const h = await room.open();
  await write(h, "Finger", "One?\n* yes\n- no\n\nTwo?\n* yes\n- no");
  const pin = await room.host(h, "Finger");
  const ann = await room.join(pin, "Ann");
  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();
  await expect(h.getByRole("button", { name: "Close question" })).toBeVisible();
  // As if the finger comes down the very moment the last answer closes the question.
  await h.evaluate(() => {
    const button = document.querySelector<HTMLElement>("[data-next]")!;
    new MutationObserver((_, me) => {
      if (!button.textContent!.includes("Standings")) return;
      me.disconnect();
      button.click();
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await ann.getByRole("button", { name: "yes" }).click();
  await expect(h.getByText("✓ Right")).toBeVisible();
  await h.waitForTimeout(1000);
  await expect(h.getByText("✓ Right")).toBeVisible();
  // A moment later it works, and the host's own steps never wait.
  await h.getByRole("button", { name: "Standings" }).click();
  await expect(h.getByRole("button", { name: "Next question" })).toBeEnabled();
  await h.evaluate(() => {
    const button = document.querySelector<HTMLElement>("[data-next]")!;
    new MutationObserver((_, me) => { me.disconnect(); setTimeout(() => button.click(), 50); }).observe(button, { subtree: true, childList: true, characterData: true });
    button.click();
  });
  await expect(h.getByRole("button", { name: "Close question" })).toBeVisible({ timeout: 2000 });
});

test("on a small phone nothing comes up under the second tap", async ({ room }) => {
  const h = await room.open();
  await write(h, "Taps", "Which of these swim very well, also when it is cold outside?\n* otters\n* seals\n* ducks\n- cats\n- hens\n- goats");
  const pin = await room.host(h, "Taps");
  const p = await room.join(pin, "Ann");
  await p.setViewportSize({ width: 320, height: 568 });
  await start(h);
  await expect(p.getByRole("button", { name: "Send" })).toBeVisible();
  await p.waitForTimeout(600);
  const under = () => p.evaluate(() => Array.from({ length: 56 }, (_, i) => document.elementFromPoint(160, i * 10)?.closest("button")?.textContent?.replace(/✓|Send/, "") ?? ""));
  const before = await under();
  await p.getByRole("button", { name: "otters" }).click();
  expect(await under()).toEqual(before);
});

test("the big screen also fits a tablet on its side, an upright one, and a phone lying down", async ({ room }) => {
  const h = await room.open();
  await h.goto("/library");
  await expect(h.getByRole("button", { name: "Import" })).toBeEnabled();
  const image = await h.evaluate(() => Object.assign(document.createElement("canvas"), { width: 800, height: 600 }).toDataURL("image/jpeg"));
  const options = ["Bruges", "Ghent", "Antwerp", "Leuven"].map((text, i) => ({ id: `${i}`, text }));
  const quiz = { title: "Fits", description: "", emoji: "x", questions: [{ type: "choice", prompt: "In which town is this tower with 366 steps?", seconds: 60, double: false, options, correct: ["0"], accepted: [], image }] };
  await h.getByLabel("Import a quiz file").setInputFiles({ name: "q.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(quiz)) });
  await expect(h.getByRole("heading", { name: "Fits" })).toBeVisible();
  const pin = await room.host(h, "Fits");
  await room.join(pin, "Ann");
  for (const [width, height] of [[1024, 768], [768, 1024], [844, 390]] as const) {
    await h.setViewportSize({ width, height });
    await expect(h.getByRole("button", { name: "Start" })).toBeInViewport({ ratio: 1 });
  }
  await start(h);
  await h.getByRole("button", { name: "Skip ahead" }).click();
  for (const [width, height] of [[844, 390], [768, 1024], [1024, 768]] as const) {
    await h.setViewportSize({ width, height });
    await expect(h.getByText("Leuven"), `${width}x${height}`).toBeInViewport({ ratio: 1 });
    await expect(h.getByRole("button", { name: "Close question" })).toBeInViewport({ ratio: 1 });
  }
});

test("a phone that already joined takes over a seat, and leaves no empty one behind", async ({ room }) => {
  const h = await room.open();
  await write(h, "Spare seat", "One?\n* yes\n- no");
  const pin = await room.host(h, "Spare seat");
  await room.join(pin, "Ann");
  const spare = await room.join(pin, "Bob2");
  const third = await room.join(pin, "Cas");
  await start(h);
  await h.getByRole("button", { name: "let someone in, or out" }).click();
  const dialog = h.getByRole("dialog", { name: "Who is in" });
  await dialog.getByRole("button", { name: "Other phone for Ann" }).click();
  await expect(dialog.getByText("The shells come along")).toBeVisible();
  const link = (await dialog.getByRole("link").getAttribute("href"))!;
  await spare.goto(link);
  await expect(spare.getByText("already plays along as Bob2")).toBeVisible();
  await accessible(spare, "taking over a seat");
  await spare.getByRole("button", { name: "Stay Bob2" }).click();
  await expect(dialog.getByRole("listitem")).toHaveCount(3);
  await spare.goto(link);
  await spare.getByRole("button", { name: "Take over" }).click();
  await expect(spare.getByRole("banner")).toContainText("Ann");
  await expect(dialog.getByRole("listitem")).toHaveText([/Ann/, /Cas/]);
  // The code worked once. Whoever is too late hears why, and still has a seat.
  await third.goto(link);
  await third.getByRole("button", { name: "Take over" }).click();
  await expect(third.getByRole("heading", { name: "That did not work" })).toBeVisible();
  await third.getByRole("button", { name: "Back to my own seat" }).click();
  await expect(third.getByRole("banner")).toContainText("Cas");
});

test("a door that is closed says so before anyone builds an otter", async ({ room }) => {
  const h = await room.open();
  await write(h, "Door", "One?\n* yes\n- no");
  const pin = await room.host(h, "Door");
  const ann = await room.join(pin, "Ann");
  const late = await room.phone();
  await late.goto(`/play/${pin}`);
  await late.getByLabel("Your name").fill("Bo");
  await h.getByRole("button", { name: "Close the door" }).click();
  await expect(late.getByText("The host has closed the door.")).toBeVisible();
  await accessible(late, "a closed door");
  await h.getByRole("button", { name: "Reopen the door" }).click();
  await expect(late.getByLabel("Your name")).toHaveValue("Bo");
  await start(h);
  await h.getByRole("button", { name: "End game" }).click();
  await h.getByRole("button", { name: "End it now?" }).click();
  await expect(late.getByText("This game is over.")).toBeVisible();
  const next = await room.host(h, "Door");
  await expect(late.getByRole("link", { name: "Another PIN" })).toBeVisible();
  // A closed door is not about the name.
  await h.getByRole("button", { name: "Close the door" }).click();
  await ann.getByRole("button", { name: "Join the next game" }).click();
  await expect(ann.getByText("The host has closed the door.")).toBeVisible();
  await expect(ann.getByRole("link", { name: "Join with another name" })).toHaveCount(0);
  await late.getByRole("link", { name: "Join the next game" }).click();
  await late.waitForURL(`**/play/${next}`);
});

test("names from the dice only", async ({ room }) => {
  const h = await room.open();
  const old = await room.host(h, BELGIUM);
  const ann = await room.join(old, "Ann");
  const pin = await room.host(h, BELGIUM);
  await rules(h);
  await h.getByRole("button", { name: "Own names" }).click();
  await expect(h.getByRole("button", { name: "Names from the dice" })).toBeVisible();
  const p = await room.phone();
  await p.goto(`/play/${pin}`);
  const name = p.getByLabel("Your name");
  await expect(name).not.toBeEditable();
  const first = await name.inputValue();
  expect(first).toMatch(/^\w+ \w+$/);
  await p.getByRole("button", { name: "Pick a name for me" }).click();
  await expect(name).not.toHaveValue(first);
  await accessible(p, "a name from the dice");
  await p.getByRole("button", { name: "Take a seat" }).click();
  await expect(p.getByText("You’re in")).toBeVisible();
  await h.getByRole("button", { name: "Add practice otter" }).click();
  await expect(h.getByText("2 otters in the water")).toBeVisible();
  // Whoever comes from another game with an own name gets the dice too.
  await ann.getByRole("button", { name: "Join the next game" }).click();
  await ann.getByRole("link", { name: "Join with another name" }).click();
  await ann.getByRole("button", { name: "Take a seat" }).click();
  await expect(h.getByText("3 otters in the water")).toBeVisible();
});

test("a closed door fits a small phone, also with the way back to a seat", async ({ room }) => {
  const h = await room.open();
  const pin = await room.host(h, BELGIUM);
  const p = await room.join(pin, "WWWWWWWWWWWWWWW");
  await start(h);
  await h.getByRole("button", { name: "End game" }).click();
  await h.getByRole("button", { name: "End it now?" }).click();
  await expect(p.getByText("You finished").or(p.getByText("That was it"))).toBeVisible();
  // A new tab knows the seat, and has not taken it.
  await p.evaluate(() => sessionStorage.clear());
  await p.setViewportSize({ width: 320, height: 568 });
  await p.reload();
  await expect(p.getByText("This game is over.")).toBeVisible();
  await fits(p);
  await p.getByRole("button", { name: /Carry on as/ }).click();
  await fits(p);
});
