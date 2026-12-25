/** Night sky with stars and a tree line. Purely decorative. */
export function Scene() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-linear-to-b from-[#0a1b22] to-[#17383f]">
      <svg className="absolute inset-0 size-full" preserveAspectRatio="xMidYMin slice" viewBox="0 0 1200 700">
        {Array.from({ length: 46 }, (_, i) => (
          <circle key={i} cx={(i * 397) % 1200} cy={(i * 211) % 470} r={i % 7 === 0 ? 2.2 : 1.2} fill="#ffe3ad" opacity={0.2 + (i % 5) * 0.12} />
        ))}
      </svg>
      <svg className="absolute inset-x-0 bottom-0 h-40 w-full" preserveAspectRatio="none" viewBox="0 0 1200 160">
        <path fill="#0f2a30" d={trees(60, 88, 1)} />
        <path fill="#0a1f25" d={trees(44, 54, 5)} />
      </svg>
    </div>
  );
}

function trees(width: number, height: number, seed: number): string {
  let d = "M0 160";
  for (let x = 0, i = seed; x < 1200; x += width, i++) {
    const top = 160 - height + ((i * 37) % 48);
    d += `L${x} 142L${x + width / 2} ${top}L${x + width} 142`;
  }
  return `${d}V160Z`;
}
