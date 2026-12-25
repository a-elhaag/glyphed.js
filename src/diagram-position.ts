/**
 * Placement across the flow, after Brandes & Köpf, "Fast and Simple Horizontal Coordinate Assignment":
 * four alignments (up or down, packed left or right), and every node gets the median of the four.
 * Compaction is a longest path over the block graph, which takes per-node widths as it is.
 */
interface Spot<T> {
  rank: number;
  /** Neighbours one layer up or down. */
  links: T[];
  /** Set on real nodes; a waypoint has none. */
  node?: unknown;
}

/** Centers for every slot. `layers` are in order, and neighbours in a layer end up at least `sep` apart. */
export function position<T extends Spot<T>>(layers: T[][], half: (s: T) => number, sep: (a: T, b: T) => number): Map<T, number> {
  const seats = (rows: T[][]) => new Map(rows.flatMap((row) => row.map((s, i) => [s, i] as const)));
  const near = (s: T, step: number, seat: Map<T, number>) =>
    [...new Set(s.links)].filter((n) => n.rank === s.rank + step).sort((a, b) => seat.get(a)! - seat.get(b)!);

  // A segment that crosses a long edge gives way to it, so long edges stay straight.
  const seat = seats(layers);
  const giveWay = new Map<T, Set<T>>();
  for (let i = 1; i < layers.length; i++) {
    const layer = layers[i];
    // The paper's linear sweep: between two long edges, upper ends must stay between theirs.
    let [from, scanned] = [0, 0];
    layer.forEach((end, at) => {
      const long = end.node ? undefined : near(end, -1, seat).find((u) => !u.node);
      if (!long && at < layer.length - 1) return;
      const to = long ? seat.get(long)! : layers[i - 1].length;
      for (; scanned <= at; scanned++) {
        const v = layer[scanned];
        for (const u of near(v, -1, seat)) {
          if (seat.get(u)! >= from && seat.get(u)! <= to) continue;
          giveWay.set(v, (giveWay.get(v) ?? new Set()).add(u));
        }
      }
      from = to;
    });
  }

  const runs = [-1, 1].flatMap((step) =>
    [1, -1].map((side) => {
      let rows = step < 0 ? layers : [...layers].reverse();
      if (side < 0) rows = rows.map((row) => [...row].reverse());
      const at = seats(rows);

      // Vertical alignment: join each slot to a median neighbour, never letting two joins cross.
      const root = new Map<T, T>();
      const block = (s: T) => root.get(s) ?? s;
      for (const row of rows) {
        let taken = -1;
        for (const v of row) {
          const next = near(v, step, at);
          const middle = (next.length - 1) / 2;
          for (const u of new Set([next[Math.floor(middle)], next[Math.ceil(middle)]])) {
            if (!u || root.has(v) || at.get(u)! <= taken) continue;
            if (step < 0 ? giveWay.get(v)?.has(u) : giveWay.get(u)?.has(v)) continue;
            root.set(v, block(u));
            taken = at.get(u)!;
          }
        }
      }

      // Horizontal compaction: blocks as close as the gaps allow, then pulled back against what follows them.
      const before = new Map<T, [T, number][]>();
      const after = new Map<T, [T, number][]>();
      const push = (map: Map<T, [T, number][]>, key: T, value: [T, number]) => {
        if (!map.get(key)?.push(value)) map.set(key, [value]);
      };
      for (const row of rows) {
        for (let i = 1; i < row.length; i++) {
          const [a, b] = [block(row[i - 1]), block(row[i])];
          const gap = sep(row[i - 1], row[i]);
          push(before, b, [a, gap]);
          push(after, a, [b, gap]);
        }
      }
      const x = new Map<T, number>();
      const order: T[] = [];
      const settle = (b: T): number => {
        let value = x.get(b);
        if (value === undefined) {
          value = Math.max(0, ...(before.get(b) ?? []).map(([a, gap]) => settle(a) + gap));
          x.set(b, value);
          order.push(b);
        }
        return value;
      };
      for (const row of rows) for (const s of row) settle(block(s));
      for (const b of order.reverse()) {
        const next = after.get(b);
        if (next) x.set(b, Math.max(x.get(b)!, Math.min(...next.map(([w, gap]) => x.get(w)! - gap))));
      }

      const out = new Map(rows.flatMap((row) => row.map((s) => [s, side * x.get(block(s))!] as const)));
      let [low, high] = [Infinity, -Infinity];
      for (const [s, v] of out) [low, high] = [Math.min(low, v - half(s)), Math.max(high, v + half(s))];
      return { out, side, low, high };
    }),
  );

  // Line the four up on the narrowest one, then take the middle of each slot's four places.
  const best = runs.reduce((a, b) => (b.high - b.low < a.high - a.low ? b : a));
  return new Map(
    layers.flat().map((s) => {
      const four = runs
        .map((r) => r.out.get(s)! + (r.side > 0 ? best.low - r.low : best.high - r.high))
        .sort((a, b) => a - b);
      return [s, (four[1] + four[2]) / 2];
    }),
  );
}

/** One coordinate to settle: `want` is where it would like to be, `after` what it must stay clear of. */
export interface Variable {
  x: number;
  want: () => number;
  /** `[other, gap]`: x >= other.x + gap. Others must come earlier in the list given to `settle`. */
  after: [Variable, number][];
}

/**
 * Moves every variable toward what it wants without breaking a gap. The furthest-left and furthest-right
 * ways of honouring the gaps both satisfy them, so their average does too.
 * ponytail: two relaxation rounds, not an exact solve (more rounds spread things out); network simplex if edges still wander.
 */
export function settle(variables: Variable[]): void {
  const before = new Map<Variable, [Variable, number][]>();
  for (const v of variables) for (const [u, gap] of v.after) before.set(u, [...(before.get(u) ?? []), [v, gap]]);
  for (let round = 0; round < 2; round++) {
    const want = variables.map((v) => v.want());
    const low = new Map<Variable, number>();
    const high = new Map<Variable, number>();
    variables.forEach((v, i) => low.set(v, Math.max(want[i], ...v.after.map(([u, gap]) => low.get(u)! + gap))));
    for (let i = variables.length - 1; i >= 0; i--) {
      const v = variables[i];
      high.set(v, Math.min(want[i], ...(before.get(v) ?? []).map(([w, gap]) => high.get(w)! - gap)));
    }
    for (const v of variables) v.x = (low.get(v)! + high.get(v)!) / 2;
  }
}
