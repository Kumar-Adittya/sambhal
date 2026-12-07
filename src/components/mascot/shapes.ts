/**
 * Sambhaal mascot family: outlines shared by the 3D engine and the static SVG fallback.
 * Coordinates are in a 2×2 box centred on 0 (y up). Corners are rounded with quadratic curves.
 */

export type MascotCharacter = "ghar" | "bolo" | "kankar";
export type MascotState = "idle" | "thinking" | "success";

export type PathCmd =
  | { t: "M"; x: number; y: number }
  | { t: "L"; x: number; y: number }
  | { t: "Q"; cx: number; cy: number; x: number; y: number };

type Pt = [x: number, y: number, radius: number];

export type CharacterSpec = {
  name: string;
  personality: string;
  color: string;
  sheen: string;
  shade: string;
  /** Eye centres (x, y) and spacing tweaks. */
  eyes: { y: number; gap: number; size: number };
  outline: () => PathCmd[];
};

/** Rounds every corner of a closed polygon; each point carries its own corner radius. */
export function roundedPolygon(points: Pt[]): PathCmd[] {
  const n = points.length;
  const cmds: PathCmd[] = [];
  const corner = (i: number) => {
    const [x, y, r] = points[i];
    const [px, py] = points[(i - 1 + n) % n];
    const [nx, ny] = points[(i + 1) % n];
    const dIn = Math.hypot(x - px, y - py);
    const dOut = Math.hypot(nx - x, ny - y);
    const rIn = Math.min(r, dIn / 2);
    const rOut = Math.min(r, dOut / 2);
    return {
      a: [x + ((px - x) / dIn) * rIn, y + ((py - y) / dIn) * rIn] as const,
      c: [x, y] as const,
      b: [x + ((nx - x) / dOut) * rOut, y + ((ny - y) / dOut) * rOut] as const,
    };
  };
  for (let i = 0; i < n; i++) {
    const { a, c, b } = corner(i);
    cmds.push(i === 0 ? { t: "M", x: a[0], y: a[1] } : { t: "L", x: a[0], y: a[1] });
    cmds.push({ t: "Q", cx: c[0], cy: c[1], x: b[0], y: b[1] });
  }
  const first = cmds[0] as { x: number; y: number };
  cmds.push({ t: "L", x: first.x, y: first.y });
  return cmds;
}

/** Ghar: a soft house-shaped pebble, our logo's home made into a companion. Calm, ready to help. */
function gharOutline() {
  return roundedPolygon([
    [-0.9, -0.88, 0.4],
    [0.9, -0.88, 0.4],
    [0.94, 0.16, 0.36],
    [0, 1.02, 0.44],
    [-0.94, 0.16, 0.36],
  ]);
}

/** Bolo: a speech bubble with a little tail. Talkative, cheerful, celebrates wins. */
function boloOutline() {
  const pts: Pt[] = [];
  const steps = 18;
  // Circle-ish body from the tail around, leaving a gap at bottom-left for the tail.
  for (let i = 0; i <= steps; i++) {
    const a = (-0.62 + (i / steps) * 1.72) * Math.PI; // ~ -112° .. 198°
    const wob = 1 + 0.035 * Math.sin(a * 3);
    pts.push([Math.cos(a) * 0.95 * wob, Math.sin(a) * 0.9 * wob + 0.06, 0.4]);
  }
  pts.push([-0.86, -0.98, 0.12]); // tail tip
  return roundedPolygon(pts);
}

/** Kankar: a smooth, slightly lopsided river stone. Curious, quietly thinking things through. */
function kankarOutline() {
  const pts: Pt[] = [];
  const steps = 28;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    // Superellipse (n≈3) with a gentle asymmetric wobble.
    const r = Math.pow(Math.pow(Math.abs(c), 3) + Math.pow(Math.abs(s), 3), -1 / 3);
    const wob = 1 + 0.05 * Math.sin(a * 2 + 0.6) + 0.025 * Math.cos(a * 3);
    pts.push([c * r * 0.98 * wob, s * r * 0.86 * wob - 0.04, 0.3]);
  }
  return roundedPolygon(pts);
}

export const CHARACTERS: Record<MascotCharacter, CharacterSpec> = {
  ghar: {
    name: "Ghar",
    personality: "Calm, ready to help",
    color: "#2f5be6",
    sheen: "#a9bcff",
    shade: "#1d3aa6",
    eyes: { y: -0.02, gap: 0.27, size: 1 },
    outline: gharOutline,
  },
  bolo: {
    name: "Bolo",
    personality: "Cheerful, celebrates wins",
    color: "#f26f58",
    sheen: "#ffc6b8",
    shade: "#c24a35",
    eyes: { y: 0.12, gap: 0.3, size: 1.05 },
    outline: boloOutline,
  },
  kankar: {
    name: "Kankar",
    personality: "Curious, thinks things through",
    color: "#8467ee",
    sheen: "#d6caff",
    shade: "#5a43c2",
    eyes: { y: 0.06, gap: 0.3, size: 0.95 },
    outline: kankarOutline,
  },
};

export function toSvgPath(cmds: PathCmd[], scale = 1, ox = 0, oy = 0) {
  // SVG y grows downward, so flip y.
  const X = (x: number) => (ox + x * scale).toFixed(2);
  const Y = (y: number) => (oy - y * scale).toFixed(2);
  return (
    cmds
      .map((c) =>
        c.t === "Q" ? `Q${X(c.cx)} ${Y(c.cy)} ${X(c.x)} ${Y(c.y)}` : `${c.t}${X(c.x)} ${Y(c.y)}`,
      )
      .join(" ") + " Z"
  );
}
