export const turns = ["near", "far", "weave"] as const;
export type Turn = (typeof turns)[number];

// The stage is seen in shallow perspective. A shared route keeps partners on
// the same side of obstacles. Reserve space for a shoe, not just its ankle.
export function floorPath(
  objects: { x: number; y: number; toX?: number }[],
  turn?: Turn,
  contact?: { left: number; right: number },
) {
  const side = turn === "near" ? 1 : turn === "far" ? -1 : objects.reduce((a, b) => a + b.y - 464, 0) > 0 ? -1 : 1;
  const floor = (x: number) => {
    const t = Math.max(0, Math.min(1, (x - 66) / 228));
    let offset =
      turn === "weave"
        ? 32 * Math.sin(t * Math.PI * 2) * Math.sin(t * Math.PI)
        : turn
          ? side * 40 * Math.sin(t * Math.PI) ** 2
          : 0;
    const preferred = offset;
    for (const o of objects) {
      const end = o.toX ?? o.x;
      const dx = Math.max(0, Math.min(o.x, end) - x, x - Math.max(o.x, end));
      if (dx >= 114) continue;
      // Flat clearance over the obstacle, eased approach and departure.
      const k = Math.max(0, (dx - 38) / 76);
      const weight = 1 - k * k * (3 - 2 * k);
      const bound = (36 + side * (o.y - 464)) * weight + side * preferred * (1 - weight);
      offset = side * Math.max(side * offset, bound);
    }
    // At a hand contact both actors need the same depth, even on a bend.
    if (contact) {
      const distance = Math.max(0, contact.left - x, x - contact.right);
      const u = Math.min(1, distance / 60);
      const clear = Math.max(turn ? 40 : 0, ...objects.map((o) => 36 + side * (o.y - 464)));
      offset += (side * clear - offset) * (1 - u * u * (3 - 2 * u));
    }
    return 464 + offset;
  };
  // Arc-length lookup keeps cadence consistent around bends.
  const lengths = [0];
  for (let x = 1; x <= 360; x++) lengths.push(lengths[x - 1] + Math.hypot(1, floor(x) - floor(x - 1)));
  const xAt = (s: number) => {
    let a = 0,
      b = 360;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (lengths[m] < s) a = m;
      else b = m;
    }
    return a + (s - lengths[a]) / (lengths[b] - lengths[a]);
  };
  return { floor, lengths, xAt };
}
