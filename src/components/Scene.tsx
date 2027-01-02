const wave = (y: number, high: number, long: number) => {
  let d = `M0 ${y}`;
  for (let x = 0; x < 1200; x += long) d += `q${long / 4}-${high} ${long / 2} 0t${long / 2} 0`;
  return `${d}V160H0Z`;
};

/** Open air above the water, with a few sparkles. Purely decorative. */
export function Scene() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-night">
      <svg className="absolute inset-0 size-full" preserveAspectRatio="xMidYMin slice" viewBox="0 0 1200 700">
        {Array.from({ length: 14 }, (_, i) => (
          <path key={i} transform={`translate(${(i * 397 + 60) % 1200} ${(i * 211 + 40) % 470}) scale(${0.35 + (i % 4) * 0.2})`} d="M0-14Q2-2 14 0 2 2 0 14-2 2-14 0-2-2 0-14Z" fill="#fff" className="opacity-60 dark:opacity-15" />
        ))}
      </svg>
      <svg className="absolute inset-x-0 bottom-0 h-40 w-full" preserveAspectRatio="none" viewBox="0 0 1200 160">
        <path className="fill-shallow" d={wave(60, 26, 400)} />
        <path className="fill-deep" d={wave(104, 20, 300)} />
      </svg>
    </div>
  );
}
