/**
 * Reduces any SVG path to absolute M / L / C / Z, the subset the rest of the engine reads. As in SVG,
 * a path with a mistake in it is kept up to the mistake; nothing here throws.
 */
import type { Point } from "./shapes.js";

/** How many numbers one group of each command takes. */
const ARITY: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

const SEPARATOR = /[\s,]*/y;
const COMMAND = /[MLHVCSQTAZ]/iy;
const NUMBER = /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/iy;
/** An arc's two flags are single digits and may run into what follows. */
const FLAG = /[01]/y;

/** The normalized path, its tokens separated by spaces, and whether all of `d` could be read. */
export function scanPath(d: string): [path: string, valid: boolean] {
  const out: string[] = [];
  let at = 0;
  const read = (pattern: RegExp): string | undefined => {
    SEPARATOR.lastIndex = at;
    SEPARATOR.exec(d);
    pattern.lastIndex = SEPARATOR.lastIndex;
    const match = pattern.exec(d)?.[0];
    if (match !== undefined) at = pattern.lastIndex;
    return match;
  };
  /** Whether another group of numbers follows. */
  const ahead = () => {
    const from = at;
    const more = read(NUMBER) !== undefined;
    at = from;
    return more;
  };
  const emit = (command: string, ...points: Point[]) => out.push(command, ...points.flat().map(String));
  const done = (valid: boolean): [string, boolean] => [out.join(" "), valid];

  let current: Point = [0, 0];
  let start: Point = [0, 0];
  /** The last curve's second handle, for S (after C or S) and T (after Q or T) to mirror. */
  let handle: Point = [0, 0];
  let previous = "";
  let closed = false;

  for (let letter = read(COMMAND); letter; letter = read(COMMAND)) {
    let command = letter.toUpperCase();
    const relative = letter !== command;
    if (!previous && command !== "M") return done(false);
    if (command === "Z") {
      emit("Z");
      [current, previous, closed] = [start, "Z", true];
      continue;
    }
    do {
      const args: number[] = [];
      for (let i = 0; i < ARITY[command]; i++) {
        const token = read(command === "A" && (i === 3 || i === 4) ? FLAG : NUMBER);
        if (token === undefined) return done(false);
        args.push(Number(token));
      }
      const [ox, oy] = relative ? current : [0, 0];
      const point = (i: number): Point => [args[i] + ox, args[i + 1] + oy];
      const to: Point =
        command === "H" ? [args[0] + ox, current[1]] : command === "V" ? [current[0], args[0] + oy] : point(args.length - 2);
      const mirrored = (after: string): Point =>
        after.includes(previous) ? [2 * current[0] - handle[0], 2 * current[1] - handle[1]] : current;

      let curves: Point[][] = [];
      if (command === "C") curves = [[point(0), point(2), to]];
      else if (command === "S") curves = [[mirrored("CS"), point(0), to]];
      else if (command === "Q" || command === "T") {
        const q = command === "Q" ? point(0) : mirrored("QT");
        const toward = (from: Point): Point => [from[0] + ((q[0] - from[0]) * 2) / 3, from[1] + ((q[1] - from[1]) * 2) / 3];
        curves = [[toward(current), toward(to), to]];
        handle = q;
      } else if (command === "A") curves = arcCurves(current, to, args[0], args[1], args[2], args[3] === 1, args[4] === 1);

      // Huge numbers overflow to Infinity; that is a mistake in the path like any other.
      if (![...args, ...to, ...curves.flat(2)].every(Number.isFinite)) return done(false);
      // A drawing command straight after Z starts a new subpath where the closed one started.
      if (closed && command !== "M") emit("M", current);
      closed = false;

      if (command === "M") {
        emit("M", to);
        start = to;
      } else if (curves.length) {
        for (const curve of curves) emit("C", ...curve);
        if (command === "C" || command === "S") handle = curves[0][1];
      } else if (command !== "A" || to[0] !== current[0] || to[1] !== current[1]) emit("L", to);

      current = to;
      previous = command;
      if (command === "M") command = "L"; // further pairs after a moveto are linetos
    } while (ahead());
  }
  return done(/^[\s,]*$/.test(d.slice(at)));
}

/**
 * An SVG elliptical arc as cubics of at most 90 degrees each, following the spec's endpoint-to-center
 * conversion. Empty when the arc is a straight line (a zero radius) or nothing (equal endpoints).
 */
function arcCurves(from: Point, to: Point, rx: number, ry: number, rotation: number, large: boolean, sweep: boolean): Point[][] {
  [rx, ry] = [Math.abs(rx), Math.abs(ry)];
  if (!rx || !ry || (from[0] === to[0] && from[1] === to[1])) return [];
  const phi = (rotation * Math.PI) / 180;
  const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
  const [dx, dy] = [(from[0] - to[0]) / 2, (from[1] - to[1]) / 2];
  // Half the chord, on the unit circle the ellipse is a stretched copy of.
  let u = (cos * dx + sin * dy) / rx;
  let v = (cos * dy - sin * dx) / ry;
  const reach = Math.hypot(u, v);
  if (reach > 1) [rx, ry, u, v] = [rx * reach, ry * reach, u / reach, v / reach]; // radii too small to span it
  const off = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, 1 / (u * u + v * v) - 1));
  const [cu, cv] = [off * v, -off * u];
  const [mx, my] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const [cx, cy] = [mx + cos * cu * rx - sin * cv * ry, my + sin * cu * rx + cos * cv * ry];
  const a0 = Math.atan2(v - cv, u - cu);
  let turn = Math.atan2(-v - cv, -u - cu) - a0;
  if (sweep && turn < 0) turn += 2 * Math.PI;
  if (!sweep && turn > 0) turn -= 2 * Math.PI;

  const count = Math.max(1, Math.ceil(Math.abs(turn) / (Math.PI / 2) - 1e-9));
  const step = turn / count;
  const k = (4 / 3) * Math.tan(step / 4);
  /** A point given on the unit circle, put on the ellipse. */
  const place = (x: number, y: number): Point => [cx + cos * x * rx - sin * y * ry, cy + sin * x * rx + cos * y * ry];
  return Array.from({ length: count }, (_, i) => {
    const [s, e] = [a0 + step * i, a0 + step * (i + 1)];
    return [
      place(Math.cos(s) - k * Math.sin(s), Math.sin(s) + k * Math.cos(s)),
      place(Math.cos(e) + k * Math.sin(e), Math.sin(e) - k * Math.cos(e)),
      i === count - 1 ? to : place(Math.cos(e), Math.sin(e)),
    ];
  });
}

/** Any valid SVG path as absolute M / L / C / Z. */
export function normalizePath(d: string): string {
  return scanPath(d)[0];
}
