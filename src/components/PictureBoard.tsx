"use client";
import { useT } from "@/lib/i18n";
import { place, type Place, type Spot } from "@/lib/spot";

/** A picture with places on it. With `onPick` it can be tapped, or steered with the arrow keys. */
export function PictureBoard({ src, spot, pins = [], picked, onPick, className }: {
  src: string;
  /** Drawn as a circle, so only pass it when it may be seen. */
  spot?: Spot;
  pins?: (Place & { id: string; mark: React.ReactNode })[];
  picked?: Place | null;
  onPick?: (at: Place, ratio: number) => void;
  /** Limits the height. */
  className: string;
}) {
  const t = useT();
  const picture = (
    <>
      <img src={src} alt="" draggable={false} className={`block rounded-2xl ${className}`} />
      {pins.map((p) => <span key={p.id} className="pointer-events-none absolute -translate-1/2 animate-pop" style={{ left: `${p.x}%`, top: `${p.y}%` }}>{p.mark}</span>)}
      {picked && (
        <span className={`pointer-events-none absolute grid -translate-1/2 place-items-center rounded-full border-bark bg-amber ${spot ? "size-4 border-3" : "size-9 border-4"}`} style={{ left: `${picked.x}%`, top: `${picked.y}%` }}>
          {!spot && <span className="size-1.5 rounded-full bg-bark" />}
        </span>
      )}
      {/* On top, or a small one hides behind who tapped it. */}
      {spot && (
        <span
          className="pointer-events-none absolute aspect-square -translate-1/2 rounded-full border-4 border-yes bg-good/30 print:bg-transparent shadow-[0_0_0_2px_#0e2327]"
          style={{ left: `${spot.x}%`, top: `${spot.y}%`, width: `max(1.5rem, ${spot.r * 2}%)` }}
        />
      )}
    </>
  );
  // A circle or an otter at the edge sticks out a little, but a big circle not over what stands next to it.
  const box = "relative mx-auto block w-fit overflow-clip rounded-2xl [overflow-clip-margin:1rem]";
  if (!onPick) return <div className={box}>{picture}</div>;
  return (
    <button
      type="button" className={`${box} cursor-crosshair touch-manipulation`}
      aria-label={picked
        ? t("Picture. Your spot is {x}% from the left and {y}% from the top. Move it with the arrow keys.", { x: Math.round(picked.x), y: Math.round(picked.y) })
        : t("Picture. Tap a spot, or choose one with the arrow keys.")}
      onClick={(e) => {
        // Enter and space click too, but without a place.
        if (e.detail === 0) return;
        const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
        onPick(place(((e.clientX - left) / width) * 100, ((e.clientY - top) / height) * 100), height / width);
      }}
      onKeyDown={(e) => {
        const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [];
        if (dx === undefined || dy === undefined) return;
        e.preventDefault();
        const { width, height } = e.currentTarget.getBoundingClientRect();
        const step = e.shiftKey ? 10 : 2;
        const from = picked ?? { x: 50 - dx * step, y: 50 - dy * step };
        onPick(place(from.x + dx * step, from.y + dy * step), height / width);
      }}
    >{picture}</button>
  );
}
