"use client";
import Link from "next/link";
import { useRecentGames } from "@/lib/backend";
import type { GameSummary } from "@/lib/types";

/** Nobody returns to a game that was abandoned yesterday. */
const STILL_GOING_MS = 6 * 60 * 60 * 1000;

/** A way back for a host who closed the game tab. */
export function RunningGame() {
  const game = useRecentGames()?.find((g) => g.phase !== "finished" && Date.now() - g.createdAt < STILL_GOING_MS);
  if (!game) return null;
  return (
    <section className="card mt-8 flex flex-wrap items-center gap-4 border-2 border-amber" aria-label="Running game">
      <p className="mr-auto text-lg">
        <strong>{game.title}</strong> is still going, with {owls(game)}.
      </p>
      <Link className="btn btn-main" href={`/host/${game.pin}`}>Back to the game</Link>
    </section>
  );
}

/** Results stay for a week, see `cleanUp` in convex/games.ts. */
export function RecentGames() {
  const games = useRecentGames()?.filter((g) => g.phase === "finished") ?? [];
  if (games.length === 0) return null;
  return (
    <section className="mt-10">
      <h2 className="mb-3 text-2xl font-bold">Recent games</h2>
      <ul className="space-y-2">
        {games.map((game) => (
          <li key={game.pin}>
            <Link href={`/host/${game.pin}`} className="flex flex-wrap items-baseline gap-x-4 rounded-xl bg-pine px-4 py-3 hover:bg-moss">
              <span className="font-bold break-words">{game.emoji} {game.title}</span>
              <span className="text-mist">{owls(game)}, won by {game.winners.join(" & ")}</span>
              <time className="text-mist sm:ml-auto" dateTime={new Date(game.createdAt).toISOString()}>
                {new Date(game.createdAt).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
              </time>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const owls = (game: GameSummary) => `${game.players} ${game.players === 1 ? "owl" : "owls"}`;
