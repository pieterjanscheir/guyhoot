import { useT } from "@/lib/i18n";
import { Token, TOKENS } from "@/components/Token";
import { Counter } from "@/components/ui";
import { teamRanking } from "@/lib/engine";
import type { Game } from "@/lib/types";

/** Average shells per team, best first. */
export function Teams({ game }: { game: Game }) {
  const t = useT();
  const teams = teamRanking(game);
  if (teams.length === 0) return null;
  const top = Math.max(1, teams[0]!.score);
  return (
    <section className="mb-4" aria-label={t("Teams")}>
      <ol className={`grid gap-3 ${teams.length > 3 ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-flow-col sm:auto-cols-fr"}`}>
        {teams.map(({ team, score, players, rank }) => (
          <li key={team} className={`rounded-2xl bg-pine p-4 ${rank === 1 && score > 0 ? "ring-3 ring-gold" : ""}`}>
            <div className={`flex items-center ${teams.length > 3 ? "gap-2" : "gap-3"}`}>
              <Token index={team} />
              <span className="min-w-0 flex-1">
                <span className={`block font-bold ${teams.length > 3 ? "text-lg" : "text-xl"}`}>{t(TOKENS[team]!.name)}</span>
                <span className="text-mist">{t(players === 1 ? "{n} otter" : "{n} otters", { n: players })}</span>
              </span>
              <span className={`font-extrabold ${teams.length > 3 ? "text-2xl" : "text-3xl"}`}><Counter value={score} /></span>
            </div>
            <div className="mt-3 h-2.5 rounded-full" style={{ width: `${6 + (score / top) * 94}%`, background: TOKENS[team]!.color }} />
          </li>
        ))}
      </ol>
      <p className="mt-1 text-center text-mist">{t("A team scores the average of its otters.")}</p>
    </section>
  );
}
