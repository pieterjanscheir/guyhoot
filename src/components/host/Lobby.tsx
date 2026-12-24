"use client";
import { QRCodeSVG } from "qrcode.react";
import { Owl } from "@/components/Owl";
import { useAction } from "@/components/ui";
import { removePlayer, setLocked } from "@/lib/backend";
import { addBot } from "@/lib/bots";
import type { Game } from "@/lib/types";

export function Lobby({ game, onStart, busy }: { game: Game; onStart: () => void; busy: boolean }) {
  const players = Object.values(game.players).sort((a, b) => a.joinedAt - b.joinedAt);
  const { run, busy: adding } = useAction();
  const joinUrl = `${location.origin}/play/${game.pin}`;
  return (
    <main className="flex flex-1 flex-col gap-8 py-6">
      <section className="flex flex-wrap items-center justify-center gap-x-12 gap-y-6 rounded-3xl bg-paper p-6 text-bark sm:p-8">
        <div className="text-center sm:text-left">
          <p className="text-xl">Go to <strong>{location.host}</strong> and enter</p>
          <p className="text-7xl font-extrabold tracking-wider tabular-nums sm:text-8xl">{game.pin.slice(0, 3)} {game.pin.slice(3)}</p>
          <p className="mt-1 text-lg">{game.quiz.emoji} {game.quiz.title}</p>
        </div>
        <a href={joinUrl} target="_blank" rel="noreferrer" aria-label="Open the join page in a new tab">
          <QRCodeSVG value={joinUrl} size={168} bgColor="#fbf2de" fgColor="#2a2119" />
        </a>
      </section>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <p className="text-xl font-bold" aria-live="polite">{players.length} {players.length === 1 ? "owl" : "owls"} in the tree</p>
        <button className="btn" aria-pressed={game.locked} onClick={() => run(() => setLocked(game.pin, !game.locked))}>{game.locked ? "Reopen the door" : "Close the door"}</button>
        <button className="btn" disabled={adding || game.locked} onClick={() => run(() => addBot(game))}>Add practice owl</button>
        <button className="btn btn-main px-8 text-xl" disabled={players.length === 0 || busy} onClick={onStart}>Start</button>
      </div>

      {players.length === 0
        ? <p className="mt-6 text-center text-xl text-mist">The branches are empty. Scan the code to be first.</p>
        : <ul className="flex flex-wrap justify-center gap-x-3 gap-y-6">
            {players.map((p) => (
              <li key={p.id} className="animate-pop">
                <button className="group w-28 rounded-xl p-1 text-center" title={`Remove ${p.name}`} aria-label={`Remove ${p.name}`} onClick={() => run(() => removePlayer(game.pin, p.id))}>
                  <Owl look={p.look} className="mx-auto size-20" />
                  <span className="block h-2 rounded-full bg-[#6b4a30]" />
                  <span className="mt-1 block truncate text-lg font-bold group-hover:text-bad group-hover:line-through">{p.name}</span>
                </button>
              </li>
            ))}
          </ul>}
    </main>
  );
}
