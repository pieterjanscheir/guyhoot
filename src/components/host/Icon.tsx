/** Small, so the row of buttons stays on one line on a 720p projector. */
export function Icon({ name, on, onClick, children }: { name: string; on: boolean; onClick: () => void; children: string }) {
  return <button className="btn btn-quiet px-2.5 text-xl leading-none" aria-label={name} title={name} aria-pressed={on} onClick={onClick}><span className={on || children === "⛶" ? "" : "opacity-60 grayscale dark:opacity-80 dark:brightness-[2.2]"} aria-hidden>{children}</span></button>;
}
