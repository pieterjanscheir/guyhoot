import { useEffect, useState } from "react";
import { serverNow } from "@/lib/backend";
import { haze } from "@/lib/haze";

/** A picture that gets sharp while time passes. In steps, so it also works for people who want no motion. */
export function SlowPicture({ src, startedAt, seconds, clear, className }: {
  src: string;
  startedAt: number;
  seconds: number;
  /** Show all of it at once, when the answer is known. */
  clear: boolean;
  className: string;
}) {
  const [now, setNow] = useState(serverNow);
  const blur = clear ? 0 : haze(now - startedAt, seconds);
  // Also when it is already sharp: a clock that was off may still be put right.
  useEffect(() => {
    if (clear) return;
    const timer = setInterval(() => setNow(serverNow()), 250);
    return () => clearInterval(timer);
  }, [clear]);
  // The box cuts off the glow around a blurred picture, which would give its colours away early.
  return (
    <span className="mx-auto block w-fit overflow-hidden rounded-3xl" data-haze={blur}>
      <img src={src} alt="" className={className} style={blur ? { filter: `blur(${blur}px)` } : undefined} />
    </span>
  );
}
