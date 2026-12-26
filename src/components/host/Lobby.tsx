"use client";
import { useState } from "react";
import { T, useT } from "@/lib/i18n";
import { Otter } from "@/components/Otter";
import { RunningGame } from "@/components/RecentGames";
import { Token, TOKENS } from "@/components/Token";
import { byKeyboard } from "@/components/use-kept-focus";
import { useAsking, type Action } from "@/components/ui";
import { libraryLink, pickTeam, removePlayer, setApart, setCalm, setDice, setLength, setLocked, setRoomy, setTeams, shuffleGame } from "@/lib/backend";
import { addBot } from "@/lib/bots";
import { asking, LENGTHS, minutesFor, TEAM_CHOICES, TOGETHER } from "@/lib/engine";
import { JoinCode } from "./Room";
import type { Game, Player } from "@/lib/types";

/** `action` is that of the page, so *Start* waits for the choices before it. */
export function Lobby({ game, onStart, action: { run, queue, busy } }: { game: Game; onStart: () => void; action: Action }) {
  const t = useT();
  const players = Object.values(game.players).sort((a, b) => a.joinedAt - b.joinedAt);
  const asked = asking(game.quiz.questions);
  const minutes = minutesFor(game.quiz.questions, game);
  const lengths = LENGTHS.filter((n) => n < asked);
  const [open, setOpen] = useState(false);
  /** What differs from a usual game, in sight while the buttons are not. */
  const chosen = [
    ...(game.shuffled ? [t("Shuffled ✓")] : []),
    ...(game.calm ? [t("Speed does not count")] : []),
    ...(game.roomy ? [t("Double time")] : []),
    ...(game.dice ? [t("Names from the dice")] : []),
    ...(game.apart ? [t("Pictures and sound on phones too")] : []),
    ...(game.length ? [t("{n} of the {total} questions", { n: game.length, total: asked })] : []),
  ];
  const remove = (id: string) => void queue(() => removePlayer(game.pin, id));
  return (
    <main className="flex flex-1 flex-col gap-8 py-6">
      <RunningGame lobby={game.pin} />
      <section className="flex flex-wrap items-center justify-center gap-x-12 gap-y-6 rounded-3xl bg-paper p-6 text-bark sm:p-8">
        <div className="min-w-0 text-center sm:text-left">
          <p className="text-xl"><T text="Go to {site} and enter" site={<strong>{location.host}</strong>} /></p>
          <p className="text-7xl font-extrabold tracking-wider tabular-nums sm:text-8xl">{game.pin.slice(0, 3)} {game.pin.slice(3)}</p>
          <p className="mt-1 text-lg break-words">{game.quiz.emoji} <bdi>{game.quiz.title}</bdi>, {t(minutes === 1 ? "about {n} minute" : "about {n} minutes", { n: minutes })}</p>
          {!libraryLink() && <p className="mt-1">{t("Without a server only this browser can join.")}</p>}
        </div>
        <JoinCode pin={game.pin} className="size-52" />
      </section>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <p className="text-xl font-bold" aria-live="polite">{t("{otters} in the water", { otters: t(players.length === 1 ? "{n} otter" : "{n} otters", { n: players.length }) })}</p>
        <button className="btn" onClick={() => queue(() => setLocked(game.pin, !game.locked))}>{game.locked ? t("Reopen the door") : t("Close the door")}</button>
        <button className="btn" disabled={busy || game.locked} onClick={() => run(() => addBot(game))}>{t("Add practice otter")}</button>
        <label className="flex items-center gap-2">
          <span className="sr-only">{t("Play in teams")}</span>
          <select className="btn" value={game.together ? TOGETHER : (game.teams ?? 0)} onChange={(e) => { const teams = Number(e.target.value); letGo(e.target); queue(() => setTeams(game.pin, teams)); }}>
            <option value={0}>{t("Everyone for themselves")}</option>
            <option value={TOGETHER}>{t("All together")}</option>
            {TEAM_CHOICES.map((n) => <option key={n} value={n}>{t("{n} teams", { n })}</option>)}
          </select>
        </label>
        <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>{t("Rules")} <span aria-hidden>{open ? "▴" : "▾"}</span></button>
        <button className="btn btn-main px-8 text-xl" disabled={players.length === 0} onClick={onStart}>{t("Start")}</button>
        {open
          ? <div role="group" aria-label={t("Rules")} className="flex basis-full flex-wrap items-center justify-center gap-3">
              <button className="btn" onClick={() => queue(() => shuffleGame(game.pin))}>{game.shuffled ? t("Shuffled ✓") : t("Shuffle")}</button>
              <button className="btn" title={t("When it does not, a right answer earns the same however long it took")} onClick={() => queue(() => setCalm(game.pin, !game.calm))}>{game.calm ? t("Speed does not count") : t("Speed counts")}</button>
              <button className="btn" title={t("Twice as long for every question, for children or grandparents")} onClick={() => queue(() => setRoomy(game.pin, !game.roomy))}>{game.roomy ? t("Double time") : t("Normal time")}</button>
              <button className="btn" title={t("Who joins gets a made-up name, so nobody types a rude one")} onClick={() => queue(() => setDice(game.pin, !game.dice))}>{game.dice ? t("Names from the dice") : t("Own names")}</button>
              {game.quiz.questions.some((q) => (q.image && q.type !== "pin") || q.clip) && (
                <button className="btn" title={t("For people who do not see the big screen")} onClick={() => queue(() => setApart(game.pin, !game.apart))}>{game.apart ? t("Pictures and sound on phones too") : t("Pictures and sound only here")}</button>
              )}
              {lengths.length > 0 && (
                <label>
                  <span className="sr-only">{t("How many questions")}</span>
                  <select className="btn" value={game.length ?? 0} onChange={(e) => { const length = Number(e.target.value); letGo(e.target); queue(() => setLength(game.pin, length)); }}>
                    <option value={0}>{t("All {n} questions", { n: asked })}</option>
                    {lengths.map((n) => <option key={n} value={n}>{t("{n} of the {total} questions", { n, total: asked })}</option>)}
                  </select>
                </label>
              )}
            </div>
          : chosen.length > 0 && <p className="basis-full text-center font-semibold text-gold">{chosen.join(" · ")}</p>}
      </div>

      {players.length === 0
        ? <p className="mt-6 text-center text-xl text-mist">{t("The water is empty. Scan the code to be first.")}</p>
        : game.teams
          ? <div className="grid gap-4 sm:grid-flow-col sm:auto-cols-fr">
              {Array.from({ length: game.teams }, (_, team) => (
                <section key={team} className="rounded-2xl bg-pine p-4">
                  <h2 className="mb-3 flex items-center gap-3 text-2xl font-bold"><Token index={team} />{t("Team {name}", { name: t(TOKENS[team]!.name) })}</h2>
                  <Branch players={players.filter((p) => p.team === team)} crowded={players.length > 12} onRemove={remove} teams={game.teams} onMove={(id, to) => void queue(() => pickTeam(game.pin, id, to))} />
                </section>
              ))}
            </div>
          : <Branch players={players} crowded={players.length > 20} onRemove={remove} />}
    </main>
  );
}

/** After a mouse the arrows of a clicker have to start the game. With the arrow keys someone may still be choosing. */
const letGo = (list: HTMLSelectElement) => { if (!byKeyboard()) list.blur(); };

type Moves = { teams?: number; onMove?: (id: string, team: number) => void };

function Branch({ players, crowded, onRemove, ...moves }: { players: Player[]; crowded: boolean; onRemove: (id: string) => void } & Moves) {
  return (
    <ul data-alike className={`flex flex-wrap justify-center ${crowded ? "gap-x-1 gap-y-2" : "gap-x-3 gap-y-6"}`}>
      {players.map((p) => <Seat key={p.id} player={p} crowded={crowded} onRemove={() => onRemove(p.id)} {...moves} />)}
    </ul>
  );
}

function Seat({ player: { id, name, look, team }, crowded, onRemove, teams = 0, onMove }: { player: Player; crowded: boolean; onRemove: () => void } & Moves) {
  const t = useT();
  // A finger lands on an otter easily, and there is no way back.
  const [sure, setSure, settled] = useAsking(teams ? 8000 : 3000);
  const label = t(sure ? "Remove {name}?" : teams > 0 ? "{name}: remove, or change team" : "Remove {name}", { name });
  return (
    <li className="animate-pop">
      <button className={`group rounded-xl p-1 text-center ${crowded ? "w-22" : "w-28"} align-top ${sure ? "bg-bad text-bark" : ""}`} title={label} aria-label={label} aria-disabled={!settled || undefined} onClick={() => { if (!settled) return; if (sure) onRemove(); setSure(!sure); }}>
        <Otter look={look} className={`mx-auto ${crowded ? "size-12" : "size-20"}`} />
        <span className="block h-2 rounded-full bg-wave" />
        <span className={`mt-1 line-clamp-2 leading-tight font-bold break-words ${crowded ? "text-sm" : "text-lg"}`}>{sure ? t("Remove?") : name}</span>
      </button>
      {sure && teams > 0 && (
        <div className="mt-1 flex justify-center gap-1">
          {Array.from({ length: teams }, (_, to) => to !== team && (
            <button key={to} className="cursor-pointer rounded-lg p-0.5" title={t("Move {name} to team {team}", { name, team: t(TOKENS[to]!.name) })} aria-label={t("Move {name} to team {team}", { name, team: t(TOKENS[to]!.name) })} onClick={() => onMove?.(id, to)}><Token index={to} className="size-8" /></button>
          ))}
        </div>
      )}
    </li>
  );
}
