import { useEffect, useRef, useState } from "react";
import { serverNow, useCheers } from "@/lib/backend";
import { CHEERS, type Cheer } from "@/lib/cheers";
import type { Game } from "@/lib/types";

const SHOWN_MS = 2800;

/** Reactions from phones float up from the bottom of the big screen. */
export function Cheers({ game }: { game: Game }) {
  const cheers = useCheers(game.pin);
  const [flying, setFlying] = useState<(Cheer & { key: string })[]>([]);
  /** Not the ones from before this screen opened. */
  const seen = useRef<Record<string, number>>({});
  const opened = useRef(serverNow());
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const fresh = (cheers ?? []).filter((c) => c.at > (seen.current[c.player] ?? opened.current));
    if (fresh.length === 0) return;
    for (const c of fresh) seen.current[c.player] = c.at;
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
