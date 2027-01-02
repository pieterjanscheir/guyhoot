import { useEffect, useRef, useState } from "react";
import { useCheers } from "@/lib/backend";
import { CHEERS, type Cheer } from "@/lib/cheers";
import type { Game } from "@/lib/types";

const SHOWN_MS = 2800;

/** Reactions from phones float up from the bottom of the big screen. */
export function Cheers({ game }: { game: Game }) {
  const cheers = useCheers(game.pin);
  const [flying, setFlying] = useState<(Cheer & { key: string })[]>([]);
  /** Null until the first load, which holds the ones from before this screen opened. No clock: this one may be off. */
  const seen = useRef<Record<string, number> | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    if (!cheers) return;
    const known = seen.current;
    seen.current = Object.fromEntries(cheers.map((c) => [c.player, c.at]));
    const fresh = known ? cheers.filter((c) => c.at !== known[c.player]) : [];
    if (fresh.length === 0) return;
    const keyed = fresh.map((c) => ({ ...c, key: `${c.player}:${c.at}` }));
    setFlying((now) => [...now, ...keyed]);
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      setFlying((now) => now.filter((c) => !keyed.includes(c)));
    }, SHOWN_MS);
    timers.current.add(timer);
  }, [cheers]);
  useEffect(() => {
    const running = timers.current;
    return () => running.forEach(clearTimeout);
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20" aria-hidden data-cheers>
      {flying.map((c) => (
        <span key={c.key} className="absolute bottom-4 flex w-28 animate-float flex-col items-center" style={{ left: `${4 + (c.at % 83)}%` }}>
          <span className="text-5xl">{CHEERS[c.kind]!.mark}</span>
          <span className="max-w-full truncate rounded-full bg-night/85 px-2 text-sm font-bold">{game.players[c.player]?.name}</span>
        </span>
      ))}
    </div>
  );
}
