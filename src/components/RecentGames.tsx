"use client";
import { T, useLanguage, useT, type Translate } from "@/lib/i18n";
import Link from "next/link";
import { endGame, useRecentGames } from "@/lib/backend";
import { TOKENS } from "./Token";
import { ErrorText, useAction } from "./ui";
import type { GameSummary } from "@/lib/types";

/** Nobody returns to a game that was abandoned yesterday. */
const STILL_GOING_MS = 6 * 60 * 60 * 1000;

/**
 * A way back for a host who closed the game tab. In the lobby of a next game
 * (`lobby` is its PIN) also a way to end the one that still runs: without its
 * host everyone in there would wait for nothing.
 */
export function RunningGame({ lobby }: { lobby?: string }) {
  const t = useT();
  const { run, error, busy } = useAction();
  const open = useRecentGames()?.filter((g) => g.phase !== "finished" && g.pin !== lobby && Date.now() - g.createdAt < STILL_GOING_MS) ?? [];
  const game = open.find((g) => g.phase !== "lobby") ?? (lobby ? undefined : open[0]);
  if (!game) return null;
  return (
    <section className="card mt-8 flex flex-wrap items-center gap-4 border-2 border-gold" aria-label={t("Running game")}>
      <p className="mr-auto text-lg break-words">
        <T text="{title} is still going, with {otters}." title={<strong>{game.title}</strong>} otters={otters(game, t)} />
      </p>
      <Link className={`btn ${lobby ? "" : "btn-main"}`} href={`/host/${game.pin}`}>{t("Back to the game")}</Link>
      {lobby && <button className="btn" disabled={busy} onClick={() => run(() => endGame(game.pin, undefined, lobby))}>{t("Stop it and bring everyone here")}</button>}
      <ErrorText>{error}</ErrorText>
    </section>
  );
}

/** Results stay for a week, see `cleanUp` in convex/games.ts. */
export function RecentGames() {
  const t = useT();
  const language = useLanguage();
  const games = useRecentGames()?.filter((g) => g.phase === "finished") ?? [];
  if (games.length === 0) return null;
  return (
    <section className="mt-10">
      <h2 className="mb-3 text-2xl font-bold">{t("Recent games")}</h2>
      <ul className="space-y-2">
        {games.map((game) => (
          <li key={game.pin}>
            <Link href={`/host/${game.pin}`} className="flex flex-wrap items-baseline gap-x-4 rounded-xl bg-pine px-4 py-3 hover:bg-moss">
              <span className="font-bold break-words">{game.emoji} {game.title}</span>
              <span className="text-mist break-words">{game.together ? t("{otters}, all together", { otters: otters(game, t) }) : game.winners.length + game.winningTeams.length === 0 ? otters(game, t) : t("{otters}, won by {winners}", { otters: otters(game, t), winners: winners(game, t) })}</span>
              <time className="text-mist sm:ml-auto" dateTime={new Date(game.createdAt).toISOString()}>
                {new Date(game.createdAt).toLocaleString(language === "nl" ? "nl-BE" : "en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
              </time>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const winners = (game: GameSummary, t: Translate) =>
  namesOf(game.winningTeams.length ? game.winningTeams.map((team) => t("Team {name}", { name: t(TOKENS[team]!.name) })) : game.winners, t);

/** A big tie would fill the line, so name a few and count the rest. */
export function namesOf(all: string[], t: Translate): string {
  return all.length > 3 ? t("{names} and {n} others", { names: all.slice(0, 2).join(", "), n: all.length - 2 }) : all.join(" & ");
}

const otters = (game: GameSummary, t: Translate) => t(game.players === 1 ? "{n} otter" : "{n} otters", { n: game.players });
