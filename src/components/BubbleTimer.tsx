"use client";
import { useT } from "@/lib/i18n";
import { useEffect, useId, useState } from "react";
import { serverNow } from "@/lib/backend";

export function useSecondsLeft(endsAt: number | null): number {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    if (endsAt === null) return;
    setNow(serverNow());
    const timer = setInterval(() => setNow(serverNow()), 200);
    return () => clearInterval(timer);
  }, [endsAt]);
  return endsAt === null ? 0 : Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** How long a break still takes. */
export function BreakClock({ endsAt, className = "" }: { endsAt: number; className?: string }) {
  const t = useT();
  const seconds = useSecondsLeft(endsAt);
  const minutes = Math.ceil(seconds / 60);
  return (
    <p className={`font-extrabold text-gold tabular-nums ${className}`} role="timer" aria-label={seconds > 0 ? t(minutes === 1 ? "{n} minute left" : "{n} minutes left", { n: minutes }) : undefined}>
      {seconds > 0 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : t("We go on")}
    </p>
  );
}

/** A bubble of water that runs dry with the time. */
export function BubbleTimer({ startedAt, endsAt, className = "size-28" }: {
  startedAt: number;
  endsAt: number;
  className?: string;
}) {
  const t = useT();
  const id = useId();
  const seconds = useSecondsLeft(endsAt);
  const gone = Math.min(1, Math.max(0, (serverNow() - startedAt) / (endsAt - startedAt)));
  const urgent = seconds <= 5;
  return (
    <div className={`relative ${className}`} role="timer" aria-label={t("{n} seconds left", { n: seconds })}>
      <svg viewBox="0 0 100 100" className="size-full">
        <defs><clipPath id={id}><circle cx="50" cy="50" r="46" /></clipPath></defs>
        <circle cx="50" cy="50" r="46" fill="#fff3e0" />
        <g clipPath={`url(#${id})`}>
          <path
            d="M-10 4q15-8 30 0t30 0 30 0 30 0v110H-10z" fill={urgent ? "#ff9f96" : "#6cc5cb"}
            style={{ transform: `translateY(${gone * 96}px)`, transition: "transform .2s linear" }}
          />
        </g>
        <circle cx="50" cy="50" r="47" fill="none" stroke="#6b4636" strokeWidth="4" />
        <path d="M22 34q5-12 15-16" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      </svg>
      <span className="absolute inset-0 grid place-items-center">
        <span className="min-w-[1.7em] rounded-full bg-paper/90 text-bark px-2 text-center text-4xl leading-tight font-extrabold tabular-nums">{seconds}</span>
      </span>
    </div>
  );
}
