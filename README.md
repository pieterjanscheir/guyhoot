# Otterquiz

A live quiz for a room full of otters. The host puts the quiz on a big screen; everyone else joins with a PIN and answers on their phone.

Play it at **[otterquiz.vercel.app](https://otterquiz.vercel.app)**.

```sh
npm install
npm run dev     # http://localhost:3000
npm test        # game rules and server functions
npm run check   # linters, types and tests with coverage: everything but the browser
npm run e2e     # plays through it in a browser; first time: npx playwright install
```

## Playing

- **Questions:** choice (one or several right), true or false, typed, estimate, put in order, poll, word cloud, and tapping the right spot on a picture. Other pictures can start blurred and slowly get sharp. An option can be a picture too, with or without a text. A sound clip of 30 seconds at most, cut from a song, makes a music round. For people who do not see the big screen, phones can show the pictures and play the sounds too. A slide between them asks nothing: a new round, an explanation or a picture.
- **Points:** 100 shells for a right answer, up to 50 more for speed and up to 50 for a streak. With several right answers, or things to put in order, a part of it earns a part of the 100. In an estimate the closest third scores, and the very closest gets 150.
- **Big Splash:** once per game, before answering. Right doubles the shells, wrong or partly right costs 50.
- **Out of time:** what was typed or ticked but not sent yet goes along, without the Big Splash.
- **Teams:** pick 2, 3 or 4 in the lobby; players can switch on their phone until the start. A team scores the average of its players.
- **Rules:** what not every game needs is behind *Rules* in the lobby; what you chose there stays in sight.
- **Only a part:** of a long quiz, choose there how many questions to play. A next round that evening first picks those not asked yet, in the order they had.
- **Brainstorm:** after a word cloud, *Vote on these* turns the words given most into a poll, as the next question. Hide a word first and it is left out. It works from the remote control too.
- **A wrong question:** press "Does not count" at the answer. Shells, streaks and a used Big Splash go back to what they were; one more press undoes it.
- **All together:** the same menu also puts everyone on one side, against the quiz. One score for the room with up to three stars, and no ranking.
- **Speed:** *Rules* can switch the speed bonus off, so a right answer always earns the same, and can give twice the time for every question.
- **Remote control:** 📱 on the big screen makes your own phone the remote. It shows every question with its answer, how many have answered and what comes next, and it can switch autopilot and play again. A question can have a note that only shows there. The code works once and for ten minutes, and the phone stays the remote for the whole evening.
- **Made-up names:** under *Rules*, *Own names* becomes *Names from the dice*, for a class where someone would type a rude one.
- **Late or misbehaving:** during a game the PIN at the top opens the QR code and the list of players, where the host can remove someone or close the door. 📲 there lets a player with an empty battery carry on elsewhere, shells included.
- **Shuffle:** under *Rules*, mixes questions and options for that game, and once more puts them back. Opening polls stay first.
- **Your otter:** a phone remembers its name and otter for the next time.
- **Next game:** when the host opens another game the same evening, everyone still on the final screen can join it with one tap, same name and otter.
- **The whole evening:** after a second game the final screen also adds up everyone's shells, by name.
- **Revenge:** the final screen can turn the questions most of the room got wrong into a new quiz.
- **Autopilot:** the game moves on by itself, so the host can play along on their own phone.
- **Who said what:** the final screen shows per question who gave which answer.
- **What you missed:** at the end every phone lists its own mistakes with the right answers.
- **Right after all:** the ✓ next to a typed answer on the big screen counts it as right, for everyone who gave it, streaks included. The remote control can do it too, and ↶ takes it back. The final screen can add it to the quiz for next time.
- **Rude words:** click a word in a cloud, or a typed answer, and it leaves the big screen.
- **Reactions:** between questions phones can send 👏 😂 😮 🔥 ❤️, which float over the big screen.
- **Music:** quiet and made up on the spot, off until the host turns it on.
- **Waiting for:** when one or two people still have to answer, the big screen says who.
- **Fastest:** next to the answer stands who had it right first, unless speed does not count.
- **How was it:** at the end every phone can answer with one of three faces. The big screen shows how many, not who.
- **Picture of the result:** the final screen, and every phone with shells, makes a picture for the group chat.
- **A break:** a slide can have a clock of 1 to 30 minutes, on the big screen and on every phone, with a sound when it is over. The host moves on, or autopilot does, and *+1 minute* is for when the kitchen is late.
- **More time:** *+10 seconds* keeps a question open longer.
- **Clicker:** space, right arrow or page down moves the host screen on. On a laptop the number keys answer.
- **Tie-breaker:** when several people share first place at the last answer, the host can have them guess how many bubbles there are in a picture. The closest wins by one shell; everyone else watches.
- **Right answer always first:** the editor notices, as in many lists from a file or an AI, and mixes the answers with one tap.
- **Prizes:** besides the winners, the final screen names the longest streak, the quickest, the biggest splash, the biggest comeback and the closest guess.
- **How long:** the library and the lobby say about how many minutes a quiz takes, also for a part of it or with double time.
- **Try it:** in the editor, answers one question as a phone shows it, before anyone else sees it.
- **Practise:** play a quiz alone from the library, without a clock, and repeat what went wrong. *Flashcards* turns the same quiz into cards to learn by heart. Runs entirely in the browser.
- **Dutch or English:** follows the browser; the front page has a switch. Every text lives in `src/lib/dutch.ts`, and the type checker refuses one without a translation. Quizzes stay as they were written.
- **On a television:** the big screen grows with the size of the window, and shrinks on a phone lying down.
- **Light or dark:** follows the device, or pick one on the front page or in the lobby, for example light colours for a pale projector.
- **Read aloud:** 🗣️ on the host screen reads each question, its options and the answer, in the language of the quiz, with the voices of the device. After a refresh the browser wants one tap first.
- **Scores:** a poll with only numbers as options, such as 1 to 5, also shows the average.
- **Backup:** *Download all quizzes* in the library makes one file. Importing it brings back what is gone. Right after deleting a quiz, *Undo* does too.
- **On paper:** *Print*, under *More* in the library, makes a sheet to fill in, with the answers on a page of their own.
- **Question bank:** *From another quiz* in the editor copies questions out of your other quizzes. 🎲 ticks five at random, for a mixed round.
- **Share:** a link with which others can practise a quiz or take their own copy, until you stop sharing. Whoever plays it alone can put their score on a list under the link, if you want until a day you choose. You can take a name off it.

The library offers ready-made quizzes (`src/lib/ready-made.ts`) that are not in it yet.

## Questions as text

Everything saves by itself. What could not be saved, because storage is full or another device was first, waits in the library after going back.

*Paste questions* in the editor reads one question per block, with an empty line between:

```text
What is the capital of Belgium?
* Brussels
- Antwerp
> It has 19 municipalities.
! 30 double

Which animal sleeps upside down?
= bat

How tall is the Atomium?
~ 102 m

An owl can turn its head all the way round.
false
```

What an assistant writes in markdown works too: bold text, numbers, `A) B) C)` with `Answer: B`, `[x]` and ✅.

`*` right, `-` wrong (only wrong ones make a poll), `=` accepted typed answer, `~` estimate with a unit, `+` things in the right order, a single `?` a word cloud, `>` a fact shown afterwards, `%` a note for whoever hosts, `!` seconds and double points, `# Round two` a slide (with `! 10` for a break of ten minutes). *Copy instructions for an AI* puts a prompt for this format on the clipboard.

Rows copied from a spreadsheet work too: question, answers, seconds, and the number of the right answer (`2` or `1,3`), the layout of most quiz templates. *Open an Excel or CSV file* reads such a file as it is.

*Copy as text*, under *More* in the library, goes the other way: a quiz in this format, to let an AI translate it or write more like it. Pictures and sounds stay behind.

The name that players see is in `src/lib/name.ts`, and nowhere else. The address of the live site is in `.github/workflows/live.yml` and `scripts/live-commit.sh`, for the checks.

## Data

Without configuration everything lives in the browser: open the host screen and `/play/<pin>` in two tabs of the same browser to try it.

With `NEXT_PUBLIC_CONVEX_URL` set, data lives in [Convex](https://convex.dev) and players can join from any device:

```sh
npx convex dev  # signs in, creates the project, writes .env.local
```

- `src/lib/engine.ts`: all game rules, as pure functions used by both backends
- `src/lib/backend/`: `local.ts` and `remote.ts`, with the same exports
- `convex/`: schema and server functions; the server keeps time and removes games after a week

There are no accounts. A secret key in the browser owns its quizzes. *Use these quizzes on another device* in the library shows a private link with that key: it opens the same library elsewhere, and it is the only way back after clearing site data. Anyone with the link can change the quizzes.

### Formerly Guyhoot

The app used to be called Guyhoot. Two things still carry that name on purpose:

- **The keys in the browser's storage** start with `guyhoot:`. With other keys everyone would lose their quizzes.
- **[guyhoot.vercel.app](https://guyhoot.vercel.app)** shows the same site and does not redirect, because a browser keeps a library per address. To move one, open the library there, choose *Use these quizzes on another device*, change `guyhoot` to `otterquiz` in the link and open it.

On Vercel, set `CONVEX_DEPLOY_KEY` (a production deploy key from the Convex dashboard) for the Production environment. The build then publishes the Convex functions and connects the site to them; see `scripts/vercel-build.mjs`. Without the key, the site runs on browser storage only.

## Checks

- **On every pull request and on `master`** GitHub Actions runs `npm run check` on two Node versions, `npm run e2e` in Chromium, Firefox and WebKit (Safari's engine), an audit of the packages, a check of the workflow files, and CodeQL. It also starts a real Convex server on the test machine and plays on that, with 45 players answering at once. Before that it fills the database with the version on `master` and updates it, so a change that does not fit existing games fails here and not in a deployment. A failed browser test keeps its report for a week.
- **Before every deployment** `scripts/vercel-build.mjs` runs `npm run check`. If it fails, neither the site nor the Convex functions change.
- **Going back** to an earlier version: use Instant Rollback in Vercel, which only changes the site; it works with newer Convex functions. An older version in git may not deploy, because Convex refuses a schema that does not know fields already in use.
- **After every deployment, and once a day,** a browser opens the real site and asks Convex for a PIN that cannot exist. It stores nothing.
- A robot plants about 2700 mistakes, one at a time, in the game rules (`stryker.config.json`) and in the server functions (`stryker.server.json`). The tests have to notice at least 95% and 90% of them; most of the rest change nothing you could see.
- `src/lib/engine.property.test.ts` plays hundreds of random games. If one fails, it prints the shortest series of steps that goes wrong.
- Browser tests run on browser storage or on that local server, so they never touch a Convex project in the cloud.
- A push builds nothing on Vercel (`git.deploymentEnabled` in `vercel.json`), only `master` does.
- Dependabot, the check of the live site, the weekly CodeQL run and starting a workflow by hand only work once these files are on the default branch.
