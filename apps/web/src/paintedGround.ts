/**
 * Hand-painted ground, generated here so the art is original and needs no image files.
 * Each texture is brush marks in translucent dark and light, so the terrain colour shows through.
 * The same seed always paints the same tile, and marks wrap at the edges so it repeats without seams.
 */
const size = 320;

type Brush = (ctx: CanvasRenderingContext2D, random: () => number) => void;

function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const dark = (alpha: number) => `rgba(38, 24, 12, ${alpha})`;
const light = (alpha: number) => `rgba(255, 244, 214, ${alpha})`;

/** Paints one mark at random places, repeating it across the edges. */
function scatter(ctx: CanvasRenderingContext2D, random: () => number, count: number, mark: (random: () => number) => void) {
  for (let index = 0; index < count; index += 1) {
    const x = random() * size;
    const y = random() * size;
    const seed = Math.floor(random() * 4294967296);
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        ctx.save();
        ctx.translate(x + dx, y + dy);
        mark(seeded(seed));
        ctx.restore();
      }
    }
  }
}

function stroke(ctx: CanvasRenderingContext2D, color: string, width: number, points: number[]) {
  const [x0, y0, cx, cy, x1, y1] = points;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(cx, cy, x1, y1);
  ctx.stroke();
}

function blob(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, rx: number, ry: number) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Broad soft washes under the detail, as a painter would block in first. */
function wash(ctx: CanvasRenderingContext2D, random: () => number) {
  scatter(ctx, random, 14, (r) => blob(ctx, r() > 0.5 ? light(0.07) : dark(0.08), 0, 0, 30 + r() * 50, 20 + r() * 30));
}

const brushes: Record<string, Brush> = {
  snow: (ctx, random) => scatter(ctx, random, 60, (r) => stroke(ctx, light(0.35), 5 + r() * 6, [0, 0, 12, -5, 24, 0])),
  ice: (ctx, random) => {
    scatter(ctx, random, 18, (r) => blob(ctx, light(0.16), 0, 0, 16 + r() * 30, 8 + r() * 14));
    scatter(ctx, random, 26, (r) => {
      const x = 20 + r() * 25;
      const y = (r() - 0.5) * 30;
      stroke(ctx, light(0.75), 1.6, [0, 0, x * 0.6, y * 0.2, x, y]);
      stroke(ctx, dark(0.25), 1, [x * 0.55, y * 0.4, x * 0.7, y + 8, x * 0.6, y + 16]);
    });
  },
  sand: (ctx, random) => scatter(ctx, random, 30, (r) => {
    const w = 40 + r() * 55;
    stroke(ctx, light(0.5), 5, [0, 0, w / 2, -16, w, 0]);
    stroke(ctx, dark(0.3), 3.5, [4, 6, w / 2, -8, w, 3]);
  }),
  peaks: (ctx, random) => scatter(ctx, random, 34, (r) => {
    const h = 14 + r() * 24;
    ctx.fillStyle = dark(0.38);
    ctx.beginPath();
    ctx.moveTo(0, -h);
    ctx.lineTo(h * 0.9, h * 0.35);
    ctx.lineTo(h * 0.1, h * 0.35);
    ctx.fill();
    ctx.fillStyle = light(0.34);
    ctx.beginPath();
    ctx.moveTo(0, -h);
    ctx.lineTo(h * 0.1, h * 0.35);
    ctx.lineTo(-h * 0.8, h * 0.35);
    ctx.fill();
  }),
  grass: (ctx, random) => scatter(ctx, random, 170, (r) => {
    for (let blade = 0; blade < 3; blade += 1) {
      stroke(ctx, r() > 0.45 ? dark(0.4) : light(0.34), 1.7, [blade * 3, 0, blade * 3 + (r() - 0.5) * 5, -7, blade * 3 + (r() - 0.5) * 9, -11 - r() * 6]);
    }
  }),
  steppe: (ctx, random) => scatter(ctx, random, 130, (r) => {
    const w = 14 + r() * 22;
    stroke(ctx, r() > 0.45 ? light(0.4) : dark(0.32), 1.5 + r() * 2.5, [0, 0, w * 0.4, -w * 0.45, w, -w * 0.55]);
  }),
  forest: (ctx, random) => scatter(ctx, random, 90, (r) => {
    const radius = 8 + r() * 9;
    blob(ctx, dark(0.45), 3, 4, radius, radius * 0.9);
    blob(ctx, "rgba(46, 92, 48, 0.85)", 0, 0, radius, radius * 0.9);
    blob(ctx, "rgba(190, 220, 140, 0.3)", -radius * 0.3, -radius * 0.35, radius * 0.45, radius * 0.35);
  }),
  marsh: (ctx, random) => scatter(ctx, random, 80, (r) => {
    const w = 14 + r() * 34;
    stroke(ctx, r() > 0.4 ? "rgba(190, 236, 240, 0.5)" : dark(0.28), 2 + r() * 3, [0, 0, w / 2, (r() - 0.5) * 4, w, 0]);
  }),
  rock: (ctx, random) => scatter(ctx, random, 40, (r) => {
    const w = 14 + r() * 26;
    stroke(ctx, dark(0.5), 3, [0, 0, w * 0.5, -3, w, 2]);
    stroke(ctx, light(0.38), 4, [1, -4, w * 0.5, -8, w - 2, -3]);
    stroke(ctx, dark(0.32), 2, [w, 2, w + 4, 10, w - 2, 16]);
  }),
  paving: (ctx, random) => scatter(ctx, random, 110, (r) => {
    const rx = 7 + r() * 8;
    blob(ctx, dark(0.28), 1.5, 2, rx, rx * 0.65);
    blob(ctx, light(0.2 + r() * 0.14), 0, 0, rx, rx * 0.65);
  }),
  field: (ctx, random) => scatter(ctx, random, 70, (r) => stroke(ctx, r() > 0.5 ? dark(0.3) : light(0.3), 3, [0, 0, 16, 1, 32, 0]))
};

function paint(name: string, brush: Brush, seed: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { id: name, href: "" };
  const random = seeded(seed);
  wash(ctx, random);
  brush(ctx, random);
  return { id: name, href: canvas.toDataURL() };
}

export const paintedGround = typeof document === "undefined" ? [] : Object.entries(brushes).map(([name, brush], index) => paint(name, brush, 7919 * (index + 1)));
export const paintedSize = size;
