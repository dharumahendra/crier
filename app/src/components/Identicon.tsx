/** Pixel identicon (5×5, mirrored) on an ink disc: the same wallet reads the same everywhere. */
export function Identicon({ address, className = "h-8 w-8", tone = "ink" }: { address: string; className?: string; tone?: "ink" | "accent" }) {
  let h = 2166136261;
  for (let i = 0; i < address.length; i++) h = Math.imul(h ^ address.charCodeAt(i), 16777619) >>> 0;
  const cells: { x: number; y: number; c: string }[] = [];
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 3; x++) {
      const bit = (h >>> (y * 3 + x)) & 1;
      if (!bit) continue;
      const c = (h >>> (16 + ((y + x) % 8))) & 1 ? "var(--color-accent)" : "var(--color-paper)";
      cells.push({ x, y, c });
      if (x < 2) cells.push({ x: 4 - x, y, c });
    }
  return (
    <svg viewBox="0 0 10 10" aria-hidden className={`shrink-0 rounded-full ${className}`}>
      <circle cx="5" cy="5" r="5" fill={tone === "accent" ? "var(--color-accent)" : "var(--color-ink)"} />
      <g transform="translate(2.5 2.5)">
        {cells.map((p, i) => (
          <rect key={i} x={p.x} y={p.y} width="1.02" height="1.02" fill={tone === "accent" ? "var(--color-ink)" : p.c} />
        ))}
      </g>
    </svg>
  );
}
