import { BUILDING, DOWNPIPE_X, INLET_X, PLANTED, ROOTS, SEWER, SIDEWALK, SLOTS, SUBSTRATE, TREE, substrateBottom, substrateTop, surfaceY } from '../section/geometry';
import { band } from '../section/paths';
import { pointAlong } from '../section/paths';
import { FOLLOW, GONE_FROM, SpongeWater, pondDepth, rootWetness, type ComparisonSim, type StreetKind } from './waterModel';

/** Water colours. The illustration is a night scene in both themes, so there is one palette. */
export const WATER = { runoff: '#22d3ee', soil: '#38bdf8', root: '#34d399', sewer: '#93a4ba', vapour: '#a7f3d0' };

const TAU = Math.PI * 2;
const BIN = 25;

/* ------------------------------------------------------------------ fixed pathways, built on first use */

/** gently winding lines from the surface down through the substrate */
const sink = (x: number, y0: number, seed: number) => {
  const points: [number, number][] = [];
  const bottom = substrateBottom(x) - 12 - (seed % 3) * 9;
  for (let y = y0; y <= bottom; y += 4) points.push([x + Math.sin((y - y0) / 13 + seed) * Math.min(7, (y - y0) / 4), y]);
  return points;
};
const BED = [642, 672, 738, 770].map((x, i) => sink(x, surfaceY(x) + 1, i * 2));
const PAVING = [828, 866, 904, 942, 974].map((x, i) => sink(x, 178, i * 2 + 1));

function build() {
  return {
    substrate: new Path2D(band(SUBSTRATE.x0, SUBSTRATE.x1, substrateTop, substrateBottom)),
    roots: ROOTS.map((root) => new Path2D(root.d)),
    trunk: new Path2D(`M${TREE.x} ${TREE.base + 4} V96`),
    boughs: [`M${TREE.x} 98 Q${TREE.x} 78 ${TREE.x - 34} 80`, `M${TREE.x} 98 Q${TREE.x + 4} 60 ${TREE.x + 6} 40`, `M${TREE.x} 98 Q${TREE.x + 4} 80 ${TREE.x + 40} 78`].map((d) => new Path2D(d)),
    drain: new Path2D(`M${INLET_X} 178 V234 Q${INLET_X - 40} 250 ${SEWER.x + SEWER.r} ${SEWER.y - 4}`),
    pipe: new Path2D(`M${DOWNPIPE_X} ${BUILDING.roof + 4} V169`),
    spill: new Path2D(`M${PLANTED.x0 + 22} 177 Q${PLANTED.x0 + 4} 168 ${INLET_X} 177`),
  };
}
let paths: ReturnType<typeof build> | null = null;

let glow: HTMLCanvasElement | null = null;
/** soft blue blob, drawn once and stamped for every wet pore */
function glowSprite() {
  if (glow) return glow;
  glow = document.createElement('canvas');
  glow.width = glow.height = 64;
  const c = glow.getContext('2d')!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(56,189,248,.6)');
  g.addColorStop(1, 'rgba(56,189,248,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return glow;
}

/** A luminous line of water: halo, body and light moving along it in the direction of the flow. */
function stream(c: CanvasRenderingContext2D, path: Path2D, color: string, width: number, strength: number, shift: number, dash?: number[]) {
  if (strength < 0.03) return;
  c.strokeStyle = color;
  c.globalAlpha = 0.16 * strength;
  c.lineWidth = width * 3.2;
  c.stroke(path);
  c.globalAlpha = 0.9 * strength;
  c.lineWidth = width;
  if (dash) c.setLineDash(dash);
  c.lineDashOffset = -shift;
  c.stroke(path);
  if (!dash) {
    c.strokeStyle = '#ecfeff';
    c.globalAlpha = 0.75 * strength;
    c.lineWidth = width * 0.4;
    c.setLineDash([9, 24]);
    c.stroke(path);
  }
  c.setLineDash([]);
}

function canopyTop(x: number) {
  let top = Infinity;
  for (const [cx, cy, r] of [[4, 74, 44], [-30, 92, 28], [38, 90, 30], [6, 52, 26]]) {
    const dx = x - TREE.x - cx;
    if (Math.abs(dx) < r) top = Math.min(top, cy - Math.sqrt(r * r - dx * dx));
  }
  return top;
}

/** Draw one street's water in drawing units (the context is already scaled; `scale` is CSS pixels per unit). */
export function drawWater(c: CanvasRenderingContext2D, sim: ComparisonSim, kind: StreetKind, scale: number) {
  const street = sim[kind];
  const sponge = street instanceof SpongeWater ? street : null;
  const way = (paths ??= build());
  const ground = (x: number) => street.ground(x);
  const px = 1 / scale; // one CSS pixel
  const following = sim.follow >= 0;
  const dim = following ? 0.4 : 1;
  c.lineCap = 'round';
  c.lineJoin = 'round';

  /* rain: the same drops in both streets */
  c.strokeStyle = '#7dd3fc';
  c.lineWidth = Math.max(1.2 * px, 1.3);
  c.globalAlpha = 0.6 * dim;
  c.beginPath();
  for (const d of sim.drops) {
    const stop = d.x > BUILDING.x0 - 6 && d.x < BUILDING.x1 + 6 ? BUILDING.roof - 6 : sponge ? canopyTop(d.x) : Infinity;
    if (d.y > stop) continue;
    c.moveTo(d.x + 2, d.y - 14);
    c.lineTo(d.x, d.y);
  }
  c.stroke();

  if (sponge) drawSoilWater(c, sponge, way, sim.time, px, dim);

  /* standing water at the gutter */
  const depth = pondDepth(street.pond);
  if (depth > 0.2) fillTo(c, SIDEWALK.x0, sponge ? PLANTED.x0 : 1000, ground, surfaceY(INLET_X) - depth, dim);

  stream(c, way.pipe, WATER.runoff, 2.4, street.pipe * dim, sim.time * 90);

  /* runoff as one moving sheet: thicker where more water is on its way */
  const bins = new Float32Array(1000 / BIN + 2);
  for (const p of street.ps) if (p.k === 'runoff' || p.k === 'collect') bins[Math.max(0, Math.min(bins.length - 1, Math.floor(p.x / BIN)))]++;
  const smooth = (i: number) => {
    const k = Math.max(2, Math.min(bins.length - 3, i));
    return (bins[k - 2] + 2 * bins[k - 1] + 3 * bins[k] + 2 * bins[k + 1] + bins[k + 2]) / 9;
  };
  const flowAt = (x: number) => {
    const u = x / BIN - 0.5;
    const i = Math.floor(u);
    return smooth(i) * (1 - u + i) + smooth(i + 1) * (u - i);
  };
  // the sheet follows the street: to the gutter, and in the sponge-city street on into the hollow
  const end = sponge ? PLANTED.x0 + 60 : 1000;
  const sheet = (alpha: number, base: number, gain: number, max: number) => {
    c.globalAlpha = alpha * dim;
    c.fillStyle = WATER.runoff;
    c.beginPath();
    c.moveTo(SIDEWALK.x0, ground(SIDEWALK.x0));
    for (let x = SIDEWALK.x0; x <= end; x += 5) {
      const n = flowAt(x);
      // thins out to nothing where no water is on its way
      c.lineTo(x, ground(x) - Math.min(max, base * Math.min(1, n * 2.5) + n * gain));
    }
    for (let x = end; x >= SIDEWALK.x0; x -= 5) c.lineTo(x, ground(x) + 0.3);
    c.fill();
  };
  sheet(0.1, 15, 2, 26);
  sheet(0.2, 8, 1.2, 15);
  sheet(0.95, 4, 0.9, 9);
  /* direction: arrowheads that travel with the water, so it also reads in a still picture */
  c.strokeStyle = '#ecfeff';
  c.lineWidth = Math.max(1.5 * px, 2);
  for (let i = 0; i < 7; i++) {
    const s = (i * 135 + sim.time * 62) % 945;
    for (const dir of sponge ? [1] : [1, -1]) {
      const x = dir > 0 ? SIDEWALK.x0 + 10 + s : 990 - s;
      if (!(dir > 0 ? x < INLET_X - 12 : x > INLET_X + 34)) continue;
      c.globalAlpha = Math.min(1, flowAt(x) * 2.5) * dim;
      const y = ground(x) - 3;
      c.beginPath();
      c.moveTo(x - 6 * dir, y - 5);
      c.lineTo(x, y);
      c.lineTo(x - 6 * dir, y + 5);
      c.stroke();
    }
  }

  /* overflow from the full hollow back to the drain */
  if (sponge) stream(c, way.spill, WATER.runoff, 3.4, sponge.overflowing * dim, sim.time * 50);

  /* drain, connection and sewer */
  if (street.sewer > 0.02) {
    const s = Math.min(1, 0.2 + street.sewer * 1.4);
    stream(c, way.drain, WATER.runoff, 1.5 + street.sewer * 5, s * dim, sim.time * 95);
    c.save();
    c.beginPath();
    c.arc(SEWER.x, SEWER.y, SEWER.r - 2, 0, TAU);
    c.clip();
    c.globalAlpha = 0.75 * dim;
    c.fillStyle = '#1796b0';
    const top = SEWER.y + SEWER.r - 2 - Math.min(0.92, 0.12 + street.sewer * 0.8) * (2 * SEWER.r - 4);
    c.beginPath();
    c.moveTo(SEWER.x - 20, SEWER.y + 20);
    for (let x = -20; x <= 20; x += 4) c.lineTo(SEWER.x + x, top + Math.sin(x * 0.35 + sim.time * 4) * 0.9);
    c.lineTo(SEWER.x + 20, SEWER.y + 20);
    c.fill();
    c.restore();
  }

  if (following) drawFollowed(c, sim, kind, px);
  c.globalAlpha = 1;
}

/** Fill between the ground and a water level. */
function fillTo(c: CanvasRenderingContext2D, x0: number, x1: number, ground: (x: number) => number, level: number, dim: number) {
  c.beginPath();
  c.moveTo(x0, Math.max(level, ground(x0)));
  for (let x = x0; x <= x1; x += 4) c.lineTo(x, Math.min(level, ground(x)));
  for (let x = x1; x >= x0; x -= 4) c.lineTo(x, ground(x));
  c.closePath();
  c.fillStyle = WATER.runoff;
  c.globalAlpha = 0.6 * dim;
  c.fill();
}

function drawSoilWater(c: CanvasRenderingContext2D, s: SpongeWater, way: ReturnType<typeof build>, time: number, px: number, dim: number) {
  /* storage filling: one continuous body of water, brightest where the pores are wettest */
  const stored = Math.max(0, s.stored - 0.06);
  c.save();
  c.clip(way.substrate);
  c.fillStyle = WATER.soil;
  c.globalAlpha = Math.min(0.42, stored * 0.6) * dim;
  c.fill(way.substrate);
  const sprite = glowSprite();
  for (let i = 0; i < SLOTS.length; i++) {
    const wet = Math.max(0, s.fill[i] - 0.1);
    if (wet < 0.02) continue;
    c.globalAlpha = Math.min(0.5, wet * 0.75) * dim;
    c.drawImage(sprite, SLOTS[i].x - 27, SLOTS[i].y - 22, 54, 44);
  }
  c.restore();
  c.strokeStyle = WATER.soil;
  c.lineWidth = Math.max(1.3, px);
  c.globalAlpha = Math.min(0.75, stored * 1.6) * dim;
  c.stroke(way.substrate);

  /* pores holding water */
  c.fillStyle = '#bae6fd';
  const big = Math.max(1, 0.7 * px);
  for (let i = 0; i < SLOTS.length; i++) {
    const f = s.fill[i];
    if (f < 0.14) continue;
    c.globalAlpha = Math.min(0.75, f) * dim;
    c.beginPath();
    c.arc(SLOTS[i].x, SLOTS[i].y, (0.7 + f * 1.5) * big, 0, TAU);
    c.fill();
  }

  /* water finding its way down, further and further as the rain goes on */
  for (const [lines, strength] of [[BED, s.intoBed], [PAVING, s.intoPaving]] as const) {
    if (strength < 0.03) continue;
    for (const points of lines) {
      const path = new Path2D();
      const n = Math.max(3, Math.round(points.length * s.front));
      for (let i = 0; i < n && i < points.length; i++) path.lineTo(...points[i]);
      stream(c, path, WATER.runoff, 2.8, strength * dim, time * 22, [8, 8]);
    }
  }

  /* roots that can reach water light up; once they drink, the light moves toward the trunk and into the crown */
  for (let i = 0; i < ROOTS.length; i++) {
    const w = rootWetness(s.fill, i) * (0.25 + 0.75 * s.drinking);
    if (w < 0.03) continue;
    c.strokeStyle = WATER.root;
    c.globalAlpha = w * 0.9 * dim;
    c.lineWidth = Math.max(ROOTS[i].w * 0.9, px);
    c.stroke(way.roots[i]);
    if (s.drinking < 0.2 || ROOTS[i].level > 2) continue;
    c.strokeStyle = '#d1fae5';
    c.globalAlpha = w * s.drinking * dim;
    c.lineWidth = Math.max(1.6, px);
    c.setLineDash([6, 18]);
    c.lineDashOffset = time * 20;
    c.stroke(way.roots[i]);
    c.setLineDash([]);
  }
  const rising = Math.max(0, s.drinking - 0.15) * 1.18;
  stream(c, way.trunk, WATER.root, 4, rising * dim, time * 30);
  for (const bough of way.boughs) stream(c, bough, WATER.root, 2.4, rising * 0.8 * dim, time * 30);

  /* evapotranspiration: slow wisps from the leaves, fewer from the damp planted soil */
  c.strokeStyle = WATER.vapour;
  c.lineWidth = Math.max(1.8, 1.2 * px);
  for (let i = 0; i < 11; i++) {
    const leaf = i < 7;
    const u = (time * 0.11 + i * 0.37) % 1;
    const x = leaf ? TREE.x - 48 + i * 17 : [640, 664, 752, 778][i - 7];
    const from = leaf ? canopyTop(x) - 3 : surfaceY(x) - 12;
    const y = from - u * (leaf ? 48 : 34);
    c.globalAlpha = Math.sin(Math.PI * u) * rising * (leaf ? 0.85 : 0.45) * dim;
    c.beginPath();
    for (let k = 0; k <= 18; k += 2) c.lineTo(x + Math.sin((y - k) / 6 + i) * 3.4, y - k);
    c.stroke();
  }

  /* where conditions permit, a little water goes deeper: drawn faint, because how much is uncertain */
  c.strokeStyle = WATER.soil;
  c.lineWidth = Math.max(1.4, px);
  for (const p of s.ps) {
    if (p.k !== 'deep') continue;
    c.globalAlpha = 0.5 * p.fade * dim;
    c.beginPath();
    c.moveTo(p.x, p.y - 7);
    c.lineTo(p.x, p.y);
    c.stroke();
  }

  /* damp topsoil, then water standing in the hollow */
  c.fillStyle = WATER.soil;
  c.globalAlpha = Math.min(0.4, s.stored * 0.6) * dim;
  c.beginPath();
  for (let x = PLANTED.x0; x <= PLANTED.x1; x += 4) c.lineTo(x, surfaceY(x));
  for (let x = PLANTED.x1; x >= PLANTED.x0; x -= 4) c.lineTo(x, surfaceY(x) + 22);
  c.fill();
  if (s.bowl > 1) fillTo(c, PLANTED.x0, PLANTED.x1, surfaceY, 194 - 17 * Math.sqrt(s.bowlLevel), dim);
}

function drawFollowed(c: CanvasRenderingContext2D, sim: ComparisonSim, kind: StreetKind, px: number) {
  const step = FOLLOW[sim.follow];
  const t = Math.min(1, sim.followT / step.ms);
  const ease = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
  const [x, y] = pointAlong(step.path[kind], ease);

  /* where it has been */
  c.globalAlpha = 0.8;
  c.strokeStyle = '#cffafe';
  c.lineWidth = Math.max(1.3, px);
  c.setLineDash([2, 5]);
  c.beginPath();
  for (let i = 0; i < sim.follow; i++) for (const q of FOLLOW[i].path[kind]) c.lineTo(q[0], q[1]);
  for (let u = 0; u <= 1; u += 0.1) c.lineTo(...pointAlong(step.path[kind], u * ease));
  c.stroke();
  c.setLineDash([]);

  // in the conventional street the drop leaves with the sewer and is not seen again
  const gone = kind === 'before' && sim.follow >= GONE_FROM;
  const alpha = gone ? (sim.follow === GONE_FROM ? 1 - t : 0) : sim.follow === FOLLOW.length - 1 ? 1 - Math.max(0, t - 0.6) * 2.5 : 1;
  if (alpha <= 0) return;
  const size = Math.max(5, 4.4 * px);
  c.globalAlpha = 0.28 * alpha;
  c.fillStyle = '#67e8f9';
  c.beginPath();
  c.arc(x, y, size * 2.5, 0, TAU);
  c.fill();
  c.globalAlpha = alpha;
  c.fillStyle = '#ecfeff';
  c.strokeStyle = kind === 'after' && sim.follow >= 4 ? WATER.root : WATER.runoff;
  c.lineWidth = Math.max(2, 1.6 * px);
  c.beginPath();
  c.arc(x, y, size, 0, TAU);
  c.fill();
  c.stroke();
}
