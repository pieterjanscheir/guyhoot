import type { Text } from "@/lib/i18n";
import type { Look } from "@/lib/types";

export const BODIES = ["#c99672", "#8fc9bf", "#f2a7b5", "#a9b5ee", "#b5cf86", "#e3cfa6", "#a3b1b8", "#f2c765"];
export const EYES: Text[] = ["Awake", "Sleepy", "Wink", "Startled"];
export const HATS: Text[] = ["No hat", "Beanie", "Bow tie", "Starfish", "Headphones", "Party hat", "Glasses", "Scarf"];
/** The one on the icon. */
export const MASCOT: Look = { body: 0, eyes: 0, hat: 3 };

export function randomLook(): Look {
  const pick = (n: number) => Math.floor(Math.random() * n);
  return { body: pick(BODIES.length), eyes: pick(EYES.length), hat: pick(HATS.length) };
}

export type Mood = "thinking" | "right" | "wrong" | "winner";

const LINE = "#6b4636";
const DARK = "#4a2f26";
const line = { fill: "none", stroke: LINE, strokeWidth: 5, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function Eye({ x, kind, up }: { x: number; kind: number; up: boolean }) {
  if (kind === 2 && x > 0) return <path d={`M${x - 13} 14q13-20 26 0`} {...line} strokeWidth="6" />;
  if (kind === 3) return <g><circle cx={x} cy="8" r="17" fill="#fff" stroke={LINE} strokeWidth="4" /><circle cx={x} cy="8" r="6" fill={DARK} /></g>;
  if (kind === 1) return <g><path d={`M${x - 13} 8h26q0 17-13 17t-13-17z`} fill={DARK} /><path d={`M${x - 15} 8h30`} {...line} /></g>;
  return (
    <g className="animate-blink" style={{ transformBox: "fill-box", transformOrigin: "center" }}>
      <ellipse cx={x} cy="10" rx="12" ry="15" fill={DARK} />
      <circle cx={x + 4} cy={up ? 1 : 4} r="5" fill="#fff" />
      {!up && <circle cx={x - 4} cy="16" r="2.5" fill="#fff" />}
    </g>
  );
}

function Face({ eyes, mood }: { eyes: number; mood?: Mood }) {
  const kind = mood === "winner" ? 2 : mood === "wrong" || mood === "thinking" ? 0 : eyes;
  return (
    <>
      {mood === "right"
        ? <path d="M-62 14q13-20 26 0M36 14q13-20 26 0" {...line} strokeWidth="6" />
        : [-49, 49].map((x) => <Eye key={x} x={x} kind={kind} up={mood === "thinking"} />)}
      {mood === "thinking" && <><path d="M-60-20q10-6 20-2M40-27q11-6 21 3" {...line} /><circle cx="4" cy="39" r="4.5" fill={LINE} /></>}
      {mood === "wrong" && <><path d="M-64-16q12-8 24-10M64-16q-12-8-24-10M-9 42q9-9 18 0" {...line} /><path d="M-68 26q-13 19 0 23 13-4 0-23z" fill="#9bd8f7" stroke={LINE} strokeWidth="3" /></>}
      {(mood === "right" || mood === "winner") && <path d="M-14 34q14 4 28 0-2 21-14 21t-14-21z" fill="#e8747c" stroke={LINE} strokeWidth="4" strokeLinejoin="round" />}
      {!mood && <path d="M-13 34q7 9 13 0 6 9 13 0" {...line} strokeWidth="4" />}
    </>
  );
}

function Extra({ kind }: { kind: number }) {
  switch (kind) {
    case 1:
      return <><path d="M-60-52q4-58 60-58t60 58z" fill="#e8747c" /><rect x="-72" y="-64" width="144" height="22" rx="11" fill="#fff3e0" /><circle cy="-113" r="12" fill="#fff3e0" /></>;
    case 2:
      return <path d="M0 76l-34-15v30zM0 76l34-15v30z" fill="#e8747c" />;
    case 3:
      return <path transform="translate(-58 -62) rotate(-16)" d="M0-17L5-6l12 1-9 8 3 12L0 9l-11 6 3-12-9-8 12-1z" fill="#ffd66b" />;
    case 4:
      return <><path d="M-100-8Q-100-98 0-98T100-8" fill="none" strokeWidth="13" /><rect x="-117" y="-24" width="27" height="50" rx="12" fill="#ffd66b" /><rect x="90" y="-24" width="27" height="50" rx="12" fill="#ffd66b" /></>;
    case 5:
      return <><path d="M-36-70L0-122l36 52q-36-14-72 0z" fill="#a9b5ee" /><path d="M-20-92l38-6" stroke="#fff3e0" strokeWidth="8" /><circle cy="-120" r="8" fill="#ffd66b" /></>;
    case 6:
      return <g fill="rgb(255 255 255 / .25)" strokeWidth="6"><circle cx="-49" cy="10" r="27" /><circle cx="49" cy="10" r="27" /><path d="M-22 6q22-12 44 0" fill="none" /></g>;
    case 7:
      return <path d="M-78 54Q0 96 78 54q8 10 2 20Q0 112-80 74q-6-10 2-20z" fill="#e8747c" />;
    default:
      return null;
  }
}

/** A head that floats: whatever is drawn below it is the water. */
export function Otter({ look, mood, className = "size-16" }: { look: Look; mood?: Mood; className?: string }) {
  const fur = BODIES[look.body] ?? BODIES[0];
  return (
    <svg viewBox="-120 -128 240 212" preserveAspectRatio="xMidYMax" className={`overflow-visible ${className}`} aria-hidden>
      <g stroke={LINE} strokeWidth="4.5" strokeLinejoin="round" fill={fur}>
        <circle cx="-90" cy="-40" r="16" /><circle cx="90" cy="-40" r="16" />
        <path d="M-104 12C-106-46-62-78 0-78S106-46 104 12C102 56 58 78 0 78S-102 56-104 12Z" />
      </g>
      <path d="M-92 36C-94 4-58-4-34 8q18 7 34-2 16 9 34 2C58-4 94 4 92 36 80 64 44 75.5 0 75.5S-80 64-92 36Z" fill="#fff3e0" />
      <ellipse cx="-70" cy="37" rx="15" ry="9" fill="#ffb7b2" /><ellipse cx="70" cy="37" rx="15" ry="9" fill="#ffb7b2" />
      <path d="M-13 19q1-7 13-7t13 7q-3 8-13 8t-13-8Z" fill={LINE} />
      <path d="M-94 28l-18-3M-93 40l-18 3M94 28l18-3M93 40l18 3" {...line} strokeWidth="3.5" />
      <Face eyes={look.eyes} mood={mood} />
      <g stroke={LINE} strokeWidth="4.5" strokeLinejoin="round">
        {mood === "winner" ? <path d="M-34-70l-7-36 23 16L0-114l18 24 23-16-7 36Q0-80-34-70Z" fill="#ffd66b" /> : <Extra kind={look.hat} />}
      </g>
    </svg>
  );
}

const BACKDROP = { thinking: "#dcd0fa", right: "#bdebc4", wrong: "#ffd0cb", winner: "#ffeba8" };

/** How an otter takes it, on a disc in the colour of the news. */
export function Reaction({ look, mood, className = "size-36" }: { look: Look; mood: Mood; className?: string }) {
  return (
    <span className={`mx-auto grid place-items-center rounded-full ${className}`} style={{ background: BACKDROP[mood] }} data-mood={mood} aria-hidden>
      <Otter look={look} mood={mood} className="mb-[12%] size-[80%]" />
    </span>
  );
}
