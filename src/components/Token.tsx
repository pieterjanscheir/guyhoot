import { useT, type Text } from "@/lib/i18n";
/** The six river tokens that mark answer options: shape and colour together. */
export const TOKENS: { name: Text; color: string }[] = [
  { name: "Shell", color: "#f7a8a0" },
  { name: "Fish", color: "#86cdf0" },
  { name: "Starfish", color: "#ffd66b" },
  { name: "Drop", color: "#c3b2f5" },
  { name: "Boat", color: "#e6b186" },
  { name: "Leaf", color: "#a5d890" },
];

const D = "#4a2f26";
const shapes = [
  <g key="a"><path d="M12 28L4 17q-2-5 3-6 1-5 5-4 4-4 8 0 4-1 5 4 5 1 3 6l-8 11z" fill={D} /><path d="M10 13l3 11M16 11v13M22 13l-3 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></g>,
  <g key="f"><path d="M3 16Q12 5 22 14l7-6v16l-7-6Q12 27 3 16z" fill={D} /><circle cx="10" cy="14.5" r="1.6" fill="currentColor" /></g>,
  <path key="b" d="M16 3l4 9 9 1-7 6 2 10-8-5-8 5 2-10-7-6 9-1z" fill={D} stroke={D} strokeWidth="2" strokeLinejoin="round" />,
  <path key="m" d="M16 3q9 11 9 17a9 9 0 0 1-18 0Q7 14 16 3z" fill={D} />,
  <path key="s" d="M15 3v15H5zM17 6q8 5 9 12h-9zM3 20h26q-3 8-8 8H11q-5 0-8-8z" fill={D} />,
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
