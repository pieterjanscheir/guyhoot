import type { Text } from "@/lib/i18n";
import type { Look } from "@/lib/types";

export const BODIES = ["#d98f4e", "#5fa8a0", "#d9798f", "#8b9be0", "#9db35c", "#c9b18a", "#7d8f99", "#e0b23f"];
export const EYES: Text[] = ["Awake", "Sleepy", "Wink", "Startled"];
export const HATS: Text[] = ["No hat", "Beanie", "Bow tie", "Leaf", "Headphones", "Party hat", "Glasses", "Scarf"];

export function randomLook(): Look {
  const pick = (n: number) => Math.floor(Math.random() * n);
  return { body: pick(BODIES.length), eyes: pick(EYES.length), hat: pick(HATS.length) };
}

const DARK = "#2a2119";

function Eye({ x, kind }: { x: number; kind: number }) {
  const closed = kind === 2 && x > 50;
  return (
    <g>
      <circle cx={x} cy="46" r="14" fill="#fbf2de" />
      {closed ? (
        <path d={`M${x - 8} 47q8 7 16 0`} fill="none" stroke={DARK} strokeWidth="3.5" strokeLinecap="round" />
      ) : (
        <g className="animate-blink" style={{ transformBox: "fill-box", transformOrigin: "center" }}>
          <circle cx={x} cy="46" r={kind === 3 ? 4 : 7.5} fill={DARK} />
          <circle cx={x + 2.5} cy="43.5" r={kind === 3 ? 1.2 : 2.4} fill="#fff" />
        </g>
      )}
      {kind === 1 && <path d={`M${x - 14} 46a14 14 0 0 1 28 0z`} fill="rgb(0 0 0 / .32)" />}
    </g>
  );
}

function Extra({ kind }: { kind: number }) {
  switch (kind) {
    case 1:
      return (
        <g>
          <path d="M24 28q2-22 26-22t26 22z" fill="#c8553d" />
          <rect x="20" y="24" width="60" height="9" rx="4.5" fill="#fbf2de" />
          <circle cx="50" cy="6" r="5" fill="#fbf2de" />
        </g>
      );
    case 2:
      return <path d="M50 77l-15-8v16zM50 77l15-8v16z" fill="#c8553d" stroke={DARK} strokeWidth="1.5" strokeLinejoin="round" />;
    case 3:
      return <path d="M50 22q-4-18 16-20 2 18-16 20zm0 2l9-14" fill="#7fb069" stroke="#3f6b35" strokeWidth="1.5" />;
    case 4:
      return (
        <g>
          <path d="M16 46q0-34 34-34t34 34" fill="none" stroke="#26343a" strokeWidth="5" />
          <rect x="9" y="40" width="13" height="22" rx="6" fill="#ffb955" />
          <rect x="78" y="40" width="13" height="22" rx="6" fill="#ffb955" />
        </g>
      );
    case 5:
      return (
        <g>
          <path d="M36 25L52 0l12 25z" fill="#5fa8a0" />
          <path d="M42 16l18 1M47 8l10 2" stroke="#fbf2de" strokeWidth="3" />
        </g>
      );
    case 6:
      return (
        <g fill="none" stroke={DARK} strokeWidth="3">
          <circle cx="35" cy="46" r="15" />
          <circle cx="65" cy="46" r="15" />
          <path d="M48 42q2-2 4 0" />
        </g>
      );
    case 7:
      return <path d="M20 68q30 14 60 0v9q-8 4-16 5l2 16H54l-2-14q-18 0-32-7z" fill="#c8553d" />;
    default:
      return null;
  }
}

export function Owl({ look, className = "size-16" }: { look: Look; className?: string }) {
  const color = BODIES[look.body] ?? BODIES[0];
  return (
    <svg viewBox="0 0 100 104" className={className} aria-hidden>
      <path d="M38 96v6M44 96v6M56 96v6M62 96v6" stroke="#ffb955" strokeWidth="4" strokeLinecap="round" />
      <path d="M16 12l20 11h28l20-11v48a34 38 0 0 1-68 0z" fill={color} />
      <path d="M50 98a22 24 0 0 0 22-26q-22-14-44 0a22 24 0 0 0 22 26z" fill="#fbf2de" opacity=".55" />
      <path d="M16 54q-8 20 8 34 4-18-8-34zM84 54q8 20-8 34-4-18 8-34z" fill="rgb(0 0 0 / .22)" />
      <Eye x={35} kind={look.eyes} />
      <Eye x={65} kind={look.eyes} />
      <path d="M44 56h12l-6 11z" fill="#d9683c" />
      <Extra kind={look.hat} />
    </svg>
  );
}
