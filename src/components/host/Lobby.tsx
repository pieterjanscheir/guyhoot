"use client";
import { T, useT } from "@/lib/i18n";
import { Otter } from "@/components/Otter";
import { RunningGame } from "@/components/RecentGames";
import { Token, TOKENS } from "@/components/Token";
import { ErrorText, useAction } from "@/components/ui";
import { libraryLink, removePlayer, setApart, setCalm, setLength, setLocked, setTeams, shuffleGame } from "@/lib/backend";
import { addBot } from "@/lib/bots";
import { LENGTHS, TEAM_CHOICES, TOGETHER } from "@/lib/engine";
import { JoinCode } from "./Room";
import type { Game, Player } from "@/lib/types";

export function Lobby({ game, onStart, busy }: { game: Game; onStart: () => void; busy: boolean }) {
  const t = useT();
  const players = Object.values(game.players).sort((a, b) => a.joinedAt - b.joinedAt);
  const { run, queue, busy: adding, error } = useAction();
  const asked = game.quiz.questions.filter((q) => q.type !== "slide").length;
  const lengths = LENGTHS.filter((n) => n < asked);
  const remove = (id: string) => void queue(() => removePlayer(game.pin, id));
  return (
    <main className="flex flex-1 flex-col gap-8 py-6">
      <RunningGame lobby={game.pin} />
      <section className="flex flex-wrap items-center justify-center gap-x-12 gap-y-6 rounded-3xl bg-paper p-6 text-bark sm:p-8">
        <div className="min-w-0 text-center sm:text-left">
          <p className="text-xl"><T text="Go to {site} and enter" site={<strong>{location.host}</strong>} /></p>
          <p className="text-7xl font-extrabold tracking-wider tabular-nums sm:text-8xl">{game.pin.slice(0, 3)} {game.pin.slice(3)}</p>
          <p className="mt-1 text-lg break-words">{game.quiz.emoji} {game.quiz.title}</p>
          {!libraryLink() && <p className="mt-1">{t("Without a server only this browser can join.")}</p>}
        </div>
        <JoinCode pin={game.pin} size={168} />
      </section>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <p className="text-xl font-bold" aria-live="polite">{t("{otters} in the water", { otters: t(players.length === 1 ? "{n} otter" : "{n} otters", { n: players.length }) })}</p>
        <button className="btn" aria-pressed={game.locked} onClick={() => queue(() => setLocked(game.pin, !game.locked))}>{game.locked ? t("Reopen the door") : t("Close the door")}</button>
        <button className="btn" disabled={adding || game.locked} onClick={() => run(() => addBot(game))}>{t("Add practice otter")}</button>
        <button className="btn" onClick={() => queue(() => shuffleGame(game.pin))}>{game.shuffled ? t("Shuffled ✓") : t("Shuffle")}</button>
        <button className="btn" title={t("When it does not, a right answer earns the same however long it took")} onClick={() => queue(() => setCalm(game.pin, !game.calm))}>{game.calm ? t("Speed does not count") : t("Speed counts")}</button>
        {game.quiz.questions.some((q) => (q.image && q.type !== "pin") || q.clip) && (
          <button className="btn" title={t("For people who do not see the big screen")} onClick={() => queue(() => setApart(game.pin, !game.apart))}>{game.apart ? t("Pictures and sound on phones too") : t("Pictures and sound only here")}</button>
        )}
        {lengths.length > 0 && (
          <label>
            <span className="sr-only">{t("How many questions")}</span>
            <select className="btn" value={game.length ?? 0} onChange={(e) => { const length = Number(e.target.value); e.target.blur(); queue(() => setLength(game.pin, length)); }}>
              <option value={0}>{t("All {n} questions", { n: asked })}</option>
              {lengths.map((n) => <option key={n} value={n}>{t("{n} of the {total} questions", { n, total: asked })}</option>)}
            </select>
          </label>
        )}
        <label className="flex items-center gap-2">
          <span className="sr-only">{t("Play in teams")}</span>
          <select className="btn" value={game.together ? TOGETHER : (game.teams ?? 0)} onChange={(e) => { const teams = Number(e.target.value); e.target.blur(); queue(() => setTeams(game.pin, teams)); }}>
            <option value={0}>{t("Everyone for themselves")}</option>
            <option value={TOGETHER}>{t("All together")}</option>
            {TEAM_CHOICES.map((n) => <option key={n} value={n}>{t("{n} teams", { n })}</option>)}
          </select>
        </label>
        <button className="btn btn-main px-8 text-xl" disabled={players.length === 0 || busy} onClick={onStart}>{t("Start")}</button>
      </div>

      <ErrorText>{error}</ErrorText>
      {players.length === 0
        ? <p className="mt-6 text-center text-xl text-mist">{t("The water is empty. Scan the code to be first.")}</p>
        : game.teams
          ? <div className="grid gap-4 sm:grid-flow-col sm:auto-cols-fr">
              {Array.from({ length: game.teams }, (_, team) => (
                <section key={team} className="rounded-2xl bg-pine p-4">
                  <h2 className="mb-3 flex items-center gap-3 text-2xl font-bold"><Token index={team} />{t("Team {name}", { name: t(TOKENS[team]!.name) })}</h2>
                  <Branch players={players.filter((p) => p.team === team)} crowded={players.length > 12} onRemove={remove} />
                </section>
              ))}
            </div>
          : <Branch players={players} crowded={players.length > 20} onRemove={remove} />}
    </main>
  );
}

function Branch({ players, crowded, onRemove }: { players: Player[]; crowded: boolean; onRemove: (id: string) => void }) {
  const t = useT();
  return (
    <ul className={`flex flex-wrap justify-center ${crowded ? "gap-x-1 gap-y-2" : "gap-x-3 gap-y-6"}`}>
      {players.map((p) => (
        <li key={p.id} className="animate-pop">
          <button className={`group rounded-xl p-1 text-center ${crowded ? "w-20" : "w-28"}`} title={t("Remove {name}", { name: p.name })} aria-label={t("Remove {name}", { name: p.name })} onClick={() => onRemove(p.id)}>
            <Otter look={p.look} className={`mx-auto ${crowded ? "size-12" : "size-20"}`} />
            <span className="block h-2 rounded-full bg-wave" />
            <span className={`mt-1 block truncate font-bold ${crowded ? "text-sm" : "text-lg"} group-hover:text-no group-hover:line-through`}>{p.name}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
