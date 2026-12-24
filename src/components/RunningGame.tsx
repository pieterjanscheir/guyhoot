"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useHostGame } from "@/lib/backend";
import { hostedPin } from "@/lib/seat";

/** A way back for a host who closed the game tab. */
export function RunningGame() {
  const [pin, setPin] = useState<string | null>(null);
  useEffect(() => setPin(hostedPin()), []);
  return pin ? <Banner pin={pin} /> : null;
}

function Banner({ pin }: { pin: string }) {
  const game = useHostGame(pin);
  const players = Object.keys(game?.players ?? {}).length;
  if (!game || game.phase === "finished" || players === 0) return null;
  return (
    <section className="card mt-8 flex flex-wrap items-center gap-4 border-2 border-amber" aria-label="Running game">
      <p className="mr-auto text-lg">
        <strong>{game.quiz.title}</strong> is still going, with {players} {players === 1 ? "owl" : "owls"}.
      </p>
      <Link className="btn btn-main" href={`/host/${pin}`}>Back to the game</Link>
    </section>
  );
}
