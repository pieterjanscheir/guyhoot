import { useT, type Text } from "@/lib/i18n";
/** The six woodland tokens that mark answer options: shape and colour together. */
export const TOKENS: { name: Text; color: string }[] = [
  { name: "Acorn", color: "#e9935a" },
  { name: "Feather", color: "#6cc5bb" },
  { name: "Berry", color: "#ec8fa6" },
  { name: "Moon", color: "#a5b2f2" },
  { name: "Mushroom", color: "#e2c08d" },
  { name: "Leaf", color: "#a9c86a" },
];

const D = "#2a2119";
const shapes = [
  <g key="a"><path d="M8 13h16q0 11-8 15-8-4-8-15z" fill={D} /><path d="M6 12q0-6 10-6t10 6zM15 2h2v5h-2z" fill={D} /></g>,
  <g key="f"><path d="M25 4Q9 6 8 23l4 1Q26 20 25 4z" fill={D} /><path d="M6 29L20 11" stroke="currentColor" strokeWidth="1.6" /><path d="M5 29l5-6" stroke={D} strokeWidth="2.4" /></g>,
  <g key="b" fill={D}><circle cx="11" cy="21" r="6" /><circle cx="22" cy="22" r="5.5" /><path d="M11 17Q13 7 21 4q-1 8 2 14" fill="none" stroke={D} strokeWidth="2.2" /></g>,
  <path key="m" d="M20 4a12 12 0 1 0 8 17A11 11 0 0 1 20 4z" fill={D} />,
  <g key="s" fill={D}><path d="M4 17Q5 5 16 5t12 12z" /><path d="M13 19h6l1 8q-4 2-8 0z" /></g>,
  <g key="l"><path d="M16 3Q28 14 16 27 4 14 16 3z" fill={D} /><path d="M16 9v21" stroke="currentColor" strokeWidth="1.6" /></g>,
];

export function Token({ index, className = "size-11" }: { index: number; className?: string }) {
  const t = useT();
  const token = TOKENS[index % TOKENS.length]!;
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full ${className}`}
      style={{ background: token.color, color: token.color }}
    >
      <svg viewBox="0 0 32 32" className="size-[68%]" role="img" aria-label={t(token.name)}>
        {shapes[index % shapes.length]}
      </svg>
    </span>
  );
}
