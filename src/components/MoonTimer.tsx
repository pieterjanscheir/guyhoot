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

/** A full moon that is eclipsed as the time runs out. */
export function MoonTimer({ startedAt, endsAt, className = "size-28" }: {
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
        <circle cx="50" cy="50" r="46" fill={urgent ? "#ff9b85" : "#ffe3ad"} />
        <g fill="rgb(0 0 0 / .08)"><circle cx="30" cy="34" r="9" /><circle cx="68" cy="62" r="12" /><circle cx="62" cy="24" r="5" /></g>
        <circle
          clipPath={`url(#${id})`} cx="50" cy="50" r="47" fill="#21464c"
          style={{ transform: `translateX(${(1 - gone) * 96}px)`, transition: "transform .2s linear" }}
        />
        <circle cx="50" cy="50" r="47" fill="none" stroke="#ffe3ad" strokeOpacity=".35" strokeWidth="2" />
      </svg>
      <span className="absolute inset-0 grid place-items-center">
        <span className="min-w-[1.7em] rounded-full bg-night/85 px-2 text-center text-2xl font-extrabold tabular-nums">{seconds}</span>
      </span>
    </div>
  );
}
