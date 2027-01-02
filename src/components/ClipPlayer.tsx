import { useEffect, useRef } from "react";
import { useT } from "@/lib/i18n";
import { useMuted } from "@/lib/sound";

/** Starts by itself and stops when the question is over. The controls stay, to hear it once more. */
export function ClipPlayer({ src, playing, className = "" }: { src: string; playing: boolean; className?: string }) {
  const t = useT();
  const [muted] = useMuted();
  const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const player = audio.current!;
    if (!playing) return player.pause();
    const start = () => void player.play().catch(() => {});
    // Refused as long as nobody has touched the page, such as after a refresh. Then any tap will do.
    player.play().catch(() => window.addEventListener("click", start, { once: true }));
    return () => window.removeEventListener("click", start);
  }, [src, playing]);
  return <audio ref={audio} src={src} controls muted={muted} aria-label={t("Sound clip")} className={`block w-full max-w-md ${className}`} />;
}
