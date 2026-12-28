/** Mermaid text to diagram and sequence options. The text is untrusted: a line is read whole or it throws. */
import { mount, renderDiagram, type DiagramEdge, type DiagramNode, type DiagramOptions } from "./diagram.js";
import { renderSequence, type SequenceOptions, type SequenceStep } from "./sequence.js";
import type { AttachOptions } from "./observer.js";

export type MermaidStyle = Pick<DiagramOptions, "color" | "title" | "animate" | "roughness" | "seed" | "pen" | "dots" | "shade">;
export type DrawMermaidOptions = { text: string } & MermaidStyle & AttachOptions;
type Parsed = { type: "diagram"; options: DiagramOptions } | { type: "sequence"; options: SequenceOptions };

interface Line {
  /** Trimmed, without a trailing ";". */
  text: string;
  fail(): never;
}

// Every pattern here must stay linear: no two neighbouring repeats may be able to eat the same characters.
const ID = "[\\p{L}\\p{M}\\p{N}_]+";
/** ER names may hold hyphens (LINE-ITEM). */
const ENTITY = `${ID}(?:-${ID})*`;
const re = (source: string, flags = "u") => new RegExp(source, flags);
const breaks = (value: string) => value.replace(/<br\s*\/?>/gi, "\n").trim();
/** ";" separates statements, which is not supported: it must not end up inside a label. */
const joined = (value: string) => value.replace(/"[^"]*"/g, "").includes(";");
const unquote = (value: string) => (value.length > 1 && value.startsWith('"') && value.endsWith('"') ? value.slice(1, -1) : value);

const SHAPES: [open: string, close: string, shape?: DiagramNode["shape"]][] = [
  ["([", "])", "ellipse"],
  ["[(", ")]", "database"],
  ["[", "]"],
  ["(", ")"],
  ["{", "}", "diamond"],
];
const LINKS: Record<string, Partial<DiagramEdge>> = {
  "-->": { start: "none", end: "arrow" },
  "---": { start: "none", end: "none" },
  "-.->": { start: "none", end: "arrow", line: "dashed" },
  "-.-": { start: "none", end: "none", line: "dashed" },
  "<-->": { start: "arrow", end: "arrow" },
};

function flowchart(lines: Line[], direction: "down" | "right"): DiagramOptions {
  const nodes = new Map<string, DiagramNode>();
  const edges: DiagramEdge[] = [];
  const groups = new Map<string, { id: string; label: string; nodes: Set<string> }>();
  let open: { id: string; label: string; nodes: Set<string>; line: Line } | undefined;
  /** Nodes an earlier subgraph already holds. */
  const taken = new Set<string>();
  const nodeAt = re(`\\s*(${ID})`, "uy");
  // "---o" and "---x" are other links to Mermaid, not a link to a node called "o…".
  // Mermaid's `id@{ shape: cloud, label: "text" }`, for the shapes brackets can't say.
  const attrsAt = /@\{\s*shape:\s*(cloud|person|none)(?:\s*,\s*label:\s*"([^"]*)")?\s*\}/y;
  const linkAt = /\s*(-\.->|-\.-(?![-ox>])|<-->|-->|---(?![-ox>]))(?:\s*\|([^|]*)\|)?/y;
  // The other way to label a link: `-. text .->`, `-. text .-` and `-- text -->`.
  const wordsAt = /\s*(?:-\. ?([^|]+?) ?\.-(>?)(?![-ox>])|-- ([^|]+?) -->)/y;

  for (const line of lines) {
    const { text, fail } = line;
    if (/^subgraph(\s|$)/.test(text)) {
      const m = re(`^subgraph\\s+(${ID})(?:\\s*\\[([^\\[\\]]*)\\])?$`).exec(text) ?? fail();
      const id = m[1];
      if (open || nodes.has(id) || groups.has(id)) fail();
      open = { id, label: breaks(unquote((m[2] ?? id).trim())), nodes: new Set(), line };
      groups.set(id, open);
      continue;
    }
    if (text === "end") {
      // A node is drawn in its first subgraph only, so one with no node of its own would vanish.
      const members = [...(open?.nodes ?? [])];
      if (members.every((id) => taken.has(id))) fail();
      for (const id of members) taken.add(id);
      open = undefined;
      continue;
    }

    let at = 0;
    const read = (pattern: RegExp) => {
      pattern.lastIndex = at;
      const m = pattern.exec(text);
      if (m) at = pattern.lastIndex;
      return m;
    };
    const node = () => {
      const id = (read(nodeAt) ?? fail())[1];
      // A link to a subgraph would quietly become a new node of that name.
      if (id === "end" || groups.has(id)) fail();
      const known = nodes.get(id) ?? { id, label: id };
      nodes.set(id, known);
      open?.nodes.add(id);
      const attrs = read(attrsAt);
      const found = !attrs && SHAPES.find(([start]) => text.startsWith(start, at));
      if (attrs) {
        known.shape = attrs[1] as "cloud" | "person" | "none";
        if (attrs[2] !== undefined) known.label = breaks(attrs[2]);
      } else if (found) {
        const [start, close, shape] = found;
        at += start.length;
        const quoted = read(/"([^"]+)"/y);
        const words = quoted ? quoted[1] : (read(/[^[\](){}"|]+/y) ?? fail())[0];
        // [/text/] and [\text\] are parallelograms, which are not supported.
        if (!quoted && start === "[" && /^\s*[/\\]/.test(words)) fail();
        if (!text.startsWith(close, at)) fail();
        at += close.length;
        known.label = breaks(words);
        if (shape) known.shape = shape;
        else delete known.shape;
      }
      return id;
    };

    let from = node();
    while (at < text.length) {
      let link = read(linkAt);
      let kind = link?.[1];
      let words = link?.[2] ?? "";
      if (!link) {
        link = read(wordsAt) ?? fail();
        kind = link[1] === undefined ? "-->" : `-.-${link[2]}`;
        words = link[1] ?? link[3];
        // A second link inside the words would be swallowed with its node.
        if (/--|-\.|\.-/.test(words)) fail();
      }
      const to = node();
      const label = breaks(unquote(words.trim())).replace(/\n/g, " ");
      edges.push({ from, to, ...LINKS[kind!], ...(label && { label }) });
      from = to;
    }
  }
  if (open) open.line.fail();
  return {
    direction,
    nodes: [...nodes.values()],
    edges,
    groups: [...groups.values()].map((g) => ({ id: g.id, label: g.label, nodes: [...g.nodes] })),
  };
}

type Frame = Extract<SequenceStep, { frame: string }> & { elseLabel?: string };

function sequence(lines: Line[]): SequenceOptions {
  const people = new Map<string, string>();
  const steps: SequenceStep[] = [];
  const stack: { frame: Frame; into: SequenceStep[]; line: Line }[] = [];
  let into = steps;
  const person = (id: string) => {
    if (!people.has(id)) people.set(id, id);
    return id;
  };
  const participant = re(`^(?:participant|actor)\\s+(${ID})(?:\\s+as\\s+(.*))?$`);
  const message = re(`^(${ID})\\s*(-->>|->>|-->|->)\\s*([+-]?)\\s*(${ID})\\s*:(.*)$`);
  const note = re(`^[Nn]ote\\s+over\\s+(${ID})(?:\\s*,\\s*(${ID}))?\\s*:(.*)$`);

  for (const line of lines) {
    const { text, fail } = line;
    if (joined(text)) fail();
    let m: RegExpExecArray | null;
    if ((m = participant.exec(text))) {
      people.set(m[1], breaks(m[2] ?? m[1]));
    } else if ((m = message.exec(text))) {
      const [, from, arrow, sign, to, words] = m;
      const label = breaks(words);
      into.push({
        from: person(from),
        to: person(to),
        ...(label && { label }),
        line: arrow.startsWith("--") ? "dashed" : "solid",
        ...(sign === "+" && { activate: true }),
        ...(sign === "-" && { deactivate: true }),
      });
    } else if ((m = note.exec(text))) {
      into.push({ note: breaks(m[3]), over: [m[1], m[2]].filter(Boolean).map(person) });
    } else if ((m = /^(loop|alt|opt)(?:\s+(.*))?$/.exec(text))) {
      const frame: Frame = { frame: m[1] as Frame["frame"], label: breaks(m[2] ?? ""), steps: [] };
      into.push(frame);
      stack.push({ frame, into, line });
      into = frame.steps;
    } else if ((m = /^else(?:\s+(.*))?$/.exec(text))) {
      const frame = stack[stack.length - 1]?.frame;
      if (frame?.frame !== "alt" || frame.else) fail();
      frame.elseLabel = breaks(m[1] ?? "");
      into = frame.else = [];
    } else if (text === "end") {
      const top = stack.pop() ?? fail();
      // An empty else would not be drawn, and its label with it.
      if (top.frame.else?.length === 0) fail();
      into = top.into;
    } else fail();
  }
  stack[stack.length - 1]?.line.fail();
  return { participants: [...people].map(([id, label]) => ({ id, label })), steps };
}

/** A node per name, always a table so it is drawn as a box, rows or not. */
function tables() {
  const nodes = new Map<string, DiagramNode & { rows: string[] }>();
  const node = (id: string) => {
    let found = nodes.get(id);
    if (!found) nodes.set(id, (found = { id, label: id, rows: [] }));
    return found;
  };
  return { nodes, node };
}

const CARDINALITY: Record<string, string> = { "||": "1", "|o": "0..1", "o|": "0..1", "}o": "0..*", "o{": "0..*", "}|": "1..*", "|{": "1..*" };

function er(lines: Line[]): DiagramOptions {
  const { nodes, node } = tables();
  const edges: DiagramEdge[] = [];
  let open: { rows: string[]; line: Line } | undefined;
  const relation = re(`^(${ENTITY})\\s*(\\|\\||\\|o|\\}o|\\}\\|)(--|\\.\\.)(\\|\\||o\\||o\\{|\\|\\{)\\s*(${ENTITY})\\s*:(.*)$`);
  const entity = re(`^(${ENTITY})\\s*\\{$`);
  const attribute = /^[^\s{}"]+\s+[^\s{}"]+(?:\s+(?:PK|FK|UK)(?:\s*,\s*(?:PK|FK|UK))*)?(?:\s+"[^"]*")?$/;

  for (const line of lines) {
    const { text, fail } = line;
    let m: RegExpExecArray | null;
    if (open) {
      if (text === "}") open = undefined;
      else if (attribute.test(text)) open.rows.push(text);
      else fail();
    } else if (joined(text)) {
      fail();
    } else if ((m = entity.exec(text))) {
      open = { rows: node(m[1]).rows, line };
    } else if ((m = relation.exec(text))) {
      const [, from, left, dashes, right, to, words] = m;
      if (!words.trim()) fail();
      const label = breaks(unquote(words.trim())).replace(/\n/g, " ");
      edges.push({
        from: node(from).id,
        to: node(to).id,
        start: "none",
        end: "none",
        fromLabel: CARDINALITY[left],
        toLabel: CARDINALITY[right],
        ...(dashes === ".." && { line: "dashed" as const }),
        ...(label && { label }),
      });
    } else fail();
  }
  open?.line.fail();
  return { nodes: [...nodes.values()], edges };
}

const RELATIONS: Record<string, Partial<DiagramEdge>> = {
  "<|--": { start: "triangle", end: "none" },
  "*--": { start: "diamond", end: "none" },
  "o--": { start: "diamond", end: "none" },
  "-->": { start: "none", end: "arrow" },
  "..>": { start: "none", end: "arrow", line: "dashed" },
  "--": { start: "none", end: "none" },
};

function classes(lines: Line[]): DiagramOptions {
  const { nodes, node } = tables();
  const edges: DiagramEdge[] = [];
  let open: { rows: string[]; line: Line } | undefined;
  const block = re(`^class\\s+(${ID})\\s*\\{$`);
  const member = re(`^(${ID})\\s*:(.*)$`);
  // "--o" and "--*" put a mark on the right, which is not supported.
  const relation = re(`^(${ID})\\s*(<\\|--|\\*--|o--|-->|\\.\\.>|--(?![o*]))\\s*(${ID})(?:\\s*:(.*))?$`);

  for (const line of lines) {
    const { text, fail } = line;
    let m: RegExpExecArray | null;
    if (open) {
      if (text === "}") open = undefined;
      else if (/[{}]/.test(text)) fail();
      else open.rows.push(text);
    } else if (joined(text)) {
      fail();
    } else if ((m = block.exec(text))) {
      open = { rows: node(m[1]).rows, line };
    } else if ((m = relation.exec(text))) {
      const label = breaks(m[4] ?? "").replace(/\n/g, " ");
      edges.push({ from: node(m[1]).id, to: node(m[3]).id, ...RELATIONS[m[2]], ...(label && { label }) });
    } else if ((m = member.exec(text)) && m[2].trim()) {
      node(m[1]).rows.push(m[2].trim());
    } else fail();
  }
  open?.line.fail();
  return { nodes: [...nodes.values()], edges };
}

/**
 * Reads the supported part of Mermaid: flowchart, sequenceDiagram, erDiagram and classDiagram.
 * Any other line throws `Error("Mermaid line N: <line>")`.
 */
export function parseMermaid(text: string): Parsed {
  const lines: Line[] = [];
  String(text)
    .split(/\r\n?|\n/)
    .forEach((raw, i) => {
      // Tabs have no glyph and would be dropped from the drawing.
      let trimmed = raw.replace(/\s+/g, " ").trim();
      if (trimmed.startsWith("%%")) return;
      if (trimmed.endsWith(";")) trimmed = trimmed.slice(0, -1).trimEnd();
      if (!trimmed) return;
      lines.push({
        text: trimmed,
        fail() {
          throw new Error(`Mermaid line ${i + 1}: ${raw}`);
        },
      });
    });

  const [head, ...body] = lines;
  if (!head) throw new Error("Mermaid line 1: ");
  const flow = /^(?:flowchart|graph)\s+(TD|TB|LR)$/.exec(head.text);
  if (flow) return { type: "diagram", options: flowchart(body, flow[1] === "LR" ? "right" : "down") };
  if (head.text === "sequenceDiagram") return { type: "sequence", options: sequence(body) };
  if (head.text === "erDiagram") return { type: "diagram", options: er(body) };
  if (head.text === "classDiagram") return { type: "diagram", options: classes(body) };
  return head.fail();
}

/** Renders Mermaid text as a hand-drawn <svg> string. Pure — no DOM, SSR-safe. `shade` does not apply to sequences. */
export function renderMermaid(text: string, options: MermaidStyle = {}): string {
  const parsed = parseMermaid(text);
  return parsed.type === "sequence"
    ? renderSequence({ ...parsed.options, ...options })
    : renderDiagram({ ...parsed.options, ...options });
}

/** Renders Mermaid text into `target` and draws it in when scrolled into view (unless `animate: false`). */
export function drawMermaid(target: HTMLElement | string, options: DrawMermaidOptions): () => void {
  return mount(target, () => renderMermaid(options.text, options), options);
}
