"use client";
import { useT } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { Otter } from "@/components/Otter";
import { Token } from "@/components/Token";
import { Teams } from "./Teams";
import { Together } from "./Together";
import { Counter } from "@/components/ui";
import { currentQuestion, ranking, together } from "@/lib/engine";
import type { Game } from "@/lib/types";

const SHOWN = 7;
/** Leaves room for the teams above it on a 720p screen. */
const SHOWN_WITH_TEAMS = 4;
/** In rem, like the rest. */
const ROW = 4.25;

export function Standings({ game }: { game: Game }) {
  return game.together
    ? <main className="my-auto w-full py-8"><Together score={together(game)} /></main>
    : <Ladder game={game} />;
}

function Ladder({ game }: { game: Game }) {
  const t = useT();
  const q = currentQuestion(game)!;
  const now = ranking(game).slice(0, game.teams ? SHOWN_WITH_TEAMS : SHOWN);
  const before = [...now].sort((a, b) => (a.player.previousRank ?? 999) - (b.player.previousRank ?? 999));
  // Start in the old order, then let everyone hop to their new branch.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), 700);
    return () => clearTimeout(timer);
  }, []);
  const top = Math.max(1, now[0]?.player.score ?? 1);
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 py-8 low:py-2">
      <h1 className="mb-6 text-5xl font-extrabold">{t("Who floats on top")}</h1>
      <Teams game={game} />
      <ol className="relative" style={{ height: `${now.length * ROW}rem` }}>
        {now.map((row, i) => {
          const { player, rank } = row;
          const gain = q.off ? 0 : game.answers[q.id]?.[player.id]?.points ?? 0;
          const place = settled ? i : before.indexOf(row);
          const climbed = player.previousRank === null ? 0 : player.previousRank - rank;
          return (
            <li key={player.id} className="absolute inset-x-0 flex items-center gap-4 transition-transform duration-700 ease-in-out" style={{ height: `${ROW}rem`, transform: `translateY(${place * ROW}rem)` }}>
              <span className="w-8 text-right text-2xl font-extrabold text-gold tabular-nums">{rank}</span>
              <Otter look={player.look} className="size-14 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline gap-3">
                  <span className="truncate text-2xl font-bold">{player.name}</span>
                  {player.team !== undefined && <Token index={player.team} className="size-6 self-center" />}
                  {settled && climbed > 0 && game.index > 0 && <span className="shrink-0 animate-pop text-yes">{t("up {n}", { n: climbed })}</span>}
                  {player.streak >= 3 && <span className="shrink-0 text-mist">{t("{n} in a row", { n: player.streak })}</span>}
                </p>
                <div className="mt-1 h-2.5 rounded-full bg-wave transition-[width] duration-700" style={{ width: `${8 + (player.score / top) * 92}%` }} />
              </div>
              {gain !== 0 && <span className={`text-lg font-semibold ${gain > 0 ? "text-yes" : "text-no"}`}>{gain > 0 ? "+" : ""}{gain}</span>}
              <span className="w-20 text-right text-2xl font-extrabold"><Counter from={player.score - gain} value={player.score} /></span>
            </li>
          );
        })}
      </ol>
    </main>
  );
}
