import type { RainLevel } from '../../rain';
import {
  BUILDING,
  DOWNPIPE_X,
  INLET_X,
  JOURNEY_STEPS,
  PLANTED,
  ROOT_NODES,
  ROOTS,
  SEWER,
  SIDEWALK,
  SLOTS,
  STREET,
  TREE,
  rng,
  substrateBottom,
  substrateTop,
  surfaceY,
} from '../section/geometry';

/**
 * Conceptual water model behind the before/after comparison. One clock and one stream of raindrops
 * drive both streets, so every difference on screen comes from the street and not from the rain.
 * Rates and capacities are chosen to make the processes readable. They are not measurements.
 */

export type StreetKind = 'before' | 'after';
/** 0 while it rains, 1 after the rain, 2 hours to days later */
export type Stage = 0 | 1 | 2;

type Kind = 'pipe' | 'runoff' | 'overflow' | 'collect' | 'sewer' | 'infil' | 'deep';
export interface Particle {
  k: Kind;
  x: number;
  y: number;
  tx: number;
  ty: number;
  v: number;
  age: number;
  seed: number;
  fade: number;
  slot: number;
}

/** A falling drop. Only `load` drops carry water into the model; the others just show the rain. */
export interface Raindrop { x: number; y: number; load: boolean }

const DROPS_PER_SECOND = [7, 17, 40];
const VISIBLE_PER_LOAD = 4;
const FALL_SPEED = 430;
/** packets per second the street drain can take, the same drain in both streets */
const DRAIN_RATE = 24;
const POND_MAX = 190;

/** The same street without the planted strip: sealed pavement on both sides of the gutter. */
export function conventionalY(x: number): number {
  return x < STREET.x1 ? surfaceY(x) : 170;
}

/** Depth of standing water at the gutter, in drawing units. */
export const pondDepth = (pond: number) => (pond < 5 ? 0 : 15 * Math.sqrt(Math.min(1, (pond - 5) / (POND_MAX - 5))));

abstract class Street {
  ps: Particle[] = [];
  /** water waiting at the gutter because the drain is busy */
  pond = 0;
  /** 0..1 share of the drain capacity in use, smoothed */
  sewer = 0;
  /** 0..1 strength of the stream in the downpipe, smoothed */
  pipe = 0;
  private drainBudget = 0;
  protected rand: () => number;

  constructor(seed: number) {
    this.rand = rng(seed);
  }

  abstract land(x: number): void;
  abstract ground(x: number): number;
  protected abstract move(p: Particle, dt: number): boolean;
  /** fraction of this street's surface water still on the move */
  get surfaceWater() {
    let n = this.pond;
    for (const p of this.ps) if (p.k === 'runoff' || p.k === 'pipe' || p.k === 'collect' || p.k === 'overflow') n++;
    return n;
  }

  protected add(p: Partial<Particle> & Pick<Particle, 'k' | 'x' | 'y'>) {
    if (this.ps.length < 420) this.ps.push({ tx: 0, ty: 0, v: 0, age: 0, seed: this.rand(), fade: 1, slot: -1, ...p });
  }

  protected downpipe() {
    this.add({ k: 'pipe', x: DOWNPIPE_X, y: BUILDING.roof + 6, ty: 168, v: 150 });
  }

  step(dt: number, _stage: Stage) {
    let inPipe = 0;
    this.ps = this.ps.filter((p) => {
      p.age += dt;
      if (p.k === 'pipe') inPipe++;
      return this.common(p, dt) ?? this.move(p, dt);
    });
    this.drainBudget = Math.min(1.5, this.drainBudget + DRAIN_RATE * dt);
    let drained = 0;
    while (this.pond >= 1 && this.drainBudget >= 1) {
      this.pond--;
      this.drainBudget--;
      drained++;
      this.add({ k: 'sewer', x: INLET_X + (this.rand() - 0.5) * 3, y: 181, v: 85 });
    }
    this.pipe += (Math.min(1, inPipe / 2) - this.pipe) * Math.min(1, dt * 2);
    this.sewer += (drained / (DRAIN_RATE * dt) - this.sewer) * Math.min(1, dt * 1.2);
  }

  /** movement that is identical in both streets */
  private common(p: Particle, dt: number): boolean | undefined {
    switch (p.k) {
      case 'pipe':
        p.y += p.v * dt;
        if (p.y >= p.ty) {
          p.k = 'runoff';
          p.x = DOWNPIPE_X + 3;
          p.v = 105;
        }
        return true;
      case 'sewer': {
        // down the inlet shaft, along the connection and into the sewer
        if (p.y < 236) {
          p.y += p.v * dt;
          return true;
        }
        const tx = SEWER.x + SEWER.r * 0.4;
        const dx = tx - p.x;
        const dy = SEWER.y + 2 - p.y;
        const d = Math.hypot(dx, dy);
        p.x += (dx / d) * p.v * dt;
        p.y += (dy / d) * p.v * dt;
        return d > 4;
      }
      default:
        return undefined;
    }
  }
}

/* ------------------------------------------------------------------ before: sealed street */

export class ConventionalWater extends Street {
  ground(x: number) {
    return conventionalY(x);
  }
  land(x: number) {
    if (x < BUILDING.x0) return;
    if (x < BUILDING.x1) this.downpipe();
    // joints and cracks let in very little
    else if (this.rand() < 0.03) this.add({ k: 'infil', x, y: this.ground(x) + 8, v: 7 });
    else this.add({ k: 'runoff', x, y: this.ground(x) - 1.5, v: 95 + this.rand() * 30 });
  }
  protected move(p: Particle, dt: number) {
    if (p.k === 'infil') {
      p.y += p.v * dt;
      p.fade -= dt * 0.3;
      return p.fade > 0;
    }
    // everything else runs along the surface to the drain, from both sides
    const dir = p.x < INLET_X ? 1 : -1;
    p.x += dir * p.v * dt;
    p.y = this.ground(p.x) - 1.5;
    if ((INLET_X - p.x) * dir > 0) return true;
    this.pond = Math.min(POND_MAX, this.pond + 1);
    return false;
  }
}

/* ------------------------------------------------------------------ after: sponge-city street */

/** moisture one packet of water adds to a pore */
const PACKET = 0.2;
/** above this, pores drain downward by gravity; below it, water stays put until roots use it */
export const HELD = 0.36;
const BOWL_MAX = 28;
const BOWL_INFILTRATION = 22;

/** neighbouring pores, with the vertical share of each link */
const LINKS: { a: number; b: number; down: number }[] = (() => {
  const out: { a: number; b: number; down: number }[] = [];
  for (let a = 0; a < SLOTS.length; a++) {
    for (let b = a + 1; b < SLOTS.length; b++) {
      const d = Math.hypot(SLOTS[a].x - SLOTS[b].x, SLOTS[a].y - SLOTS[b].y);
      if (d < 23) out.push({ a, b, down: (SLOTS[b].y - SLOTS[a].y) / d });
    }
  }
  return out;
})();
const ENTRY = SLOTS.flatMap((s, i) => (s.y - substrateTop(s.x) < 20 ? [i] : []));
const BOTTOM = SLOTS.flatMap((s, i) => (substrateBottom(s.x) - s.y < 18 ? [i] : []));
const ROOTED = SLOTS.flatMap((s, i) => (s.root ? [i] : []));
const NEAREST_ROOT = SLOTS.map((s) =>
  ROOT_NODES.reduce((best, n) => (Math.hypot(n[0] - s.x, n[1] - s.y) < Math.hypot(best[0] - s.x, best[1] - s.y) ? n : best), ROOT_NODES[0]),
);

export class SpongeWater extends Street {
  /** soil is rarely bone dry: a few pores start damp */
  static readonly START: number[] = SLOTS.map((_, i) => ((i * 7919) % 10 < 3 ? 0.12 : 0.04));
  fill = SpongeWater.START.slice();
  /** water standing in the planted depression */
  bowl = 0;
  overflowing = 0;
  /** 0..1 strength of the streams into the planted soil and through the paving, smoothed */
  intoBed = 0;
  intoPaving = 0;
  /** 0..1 how far down the water has come */
  front = 0;
  /** 0..1 how actively the tree moves stored water from root to leaf, smoothed */
  drinking = 0;
  private soak = 0;
  private deep = 0;

  ground(x: number) {
    return surfaceY(x);
  }
  get bowlLevel() {
    return Math.min(1, this.bowl / BOWL_MAX);
  }
  get stored() {
    return this.fill.reduce((a, b) => a + b, 0) / this.fill.length;
  }

  land(x: number) {
    if (x < BUILDING.x0) return;
    if (x < BUILDING.x1) this.downpipe();
    else if (x < STREET.x1) this.add({ k: 'runoff', x, y: surfaceY(x) - 1.5, v: 95 + this.rand() * 30 });
    else if (x < PLANTED.x1) this.bowl++;
    else if (!this.infiltrate(x, 176)) this.add({ k: 'collect', x, y: 174, tx: PLANTED.x1 - 30 - this.rand() * 50, v: -60 });
  }

  /** start a drop into a free pore near x; false when the soil there is full */
  private infiltrate(x: number, y: number) {
    let best = -1;
    let bestD = 60;
    for (const i of ENTRY) {
      if (this.fill[i] > 0.9) continue;
      const d = Math.abs(SLOTS[i].x - x) + this.rand() * 26;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best < 0) return false;
    this.add({ k: 'infil', x, y, tx: SLOTS[best].x, ty: SLOTS[best].y, slot: best, v: 17 + this.rand() * 9 });
    return true;
  }

  step(dt: number, stage: Stage) {
    super.step(dt, stage);
    let bed = 0;
    let paving = 0;
    for (const p of this.ps) if (p.k === 'infil') p.x < PLANTED.x1 ? bed++ : paving++;
    const ease = Math.min(1, dt * 1.6);
    this.intoBed += (Math.min(1, bed / 14) - this.intoBed) * ease;
    this.intoPaving += (Math.min(1, paving / 9) - this.intoPaving) * ease;
    this.front = Math.min(1, this.front + dt * 0.14 * Math.max(this.intoBed, this.intoPaving));

    // depression: soaks in more slowly the fuller the soil is, and spills to the drain when full
    this.soak = Math.min(2, this.soak + BOWL_INFILTRATION * (1.1 - 0.8 * this.stored) * dt);
    while (this.bowl >= 1 && this.soak >= 1) {
      this.soak--;
      const x = PLANTED.x0 + 22 + this.rand() * (PLANTED.x1 - PLANTED.x0 - 44);
      if (this.infiltrate(x, surfaceY(x))) this.bowl--;
    }
    while (this.bowl > BOWL_MAX) {
      this.bowl--;
      this.add({ k: 'overflow', x: PLANTED.x0 + 6, y: 176, v: 34 });
    }
    let spilling = 0;
    for (const p of this.ps) if (p.k === 'overflow') spilling++;
    this.overflowing += (Math.min(1, spilling / 2) - this.overflowing) * Math.min(1, dt * 1.5);

    // moisture spreads gradually between neighbouring pores, sideways by wetness and down by gravity
    const f = this.fill;
    for (const { a, b, down } of LINKS) {
      const upper = down >= 0 ? f[a] : f[b];
      const drive = 0.22 * (f[a] - f[b]) + 1.1 * down * Math.max(0, upper - HELD);
      if (Math.abs(drive) < 0.002) continue;
      const [from, to] = drive > 0 ? [a, b] : [b, a];
      const q = Math.min(Math.abs(drive) * dt, f[from] * 0.15, (1 - f[to]) * 0.15);
      f[from] -= q;
      f[to] += q;
    }
    // where conditions permit, the wettest pores at the bottom let some water go deeper
    for (const i of BOTTOM) {
      const q = Math.max(0, f[i] - HELD) * 0.06 * dt;
      f[i] -= q;
      this.deep += q;
      if (this.deep > PACKET) {
        this.deep -= PACKET;
        this.add({ k: 'deep', x: SLOTS[i].x, y: SLOTS[i].y, v: 8 + this.rand() * 5 });
      }
    }
    // roots: slow, and mostly visible once the rain has passed
    let within = 0;
    const uptake = stage === 2 ? 0.009 : 0.003;
    for (const i of ROOTED) {
      // some water stays in the soil however long the page is left open
      f[i] -= Math.max(0, f[i] - 0.2) * uptake * dt;
      within += f[i];
    }
    const moist = Math.min(1, (within / ROOTED.length) * 4);
    this.drinking += (moist * [0.12, 0.3, 1][stage] - this.drinking) * Math.min(1, dt * 0.9);
  }

  protected move(p: Particle, dt: number) {
    switch (p.k) {
      case 'runoff':
        p.x += p.v * dt;
        p.y = surfaceY(p.x) - 1.5;
        if (p.x >= INLET_X && p.slot === -1) {
          p.slot = -2;
          // some runoff still reaches the existing drain directly
          if (this.rand() < 0.12) {
            this.pond = Math.min(POND_MAX, this.pond + 1);
            return false;
          }
        }
        if (p.x >= PLANTED.x0) {
          p.k = 'collect';
          p.tx = PLANTED.x0 + 30 + this.rand() * 80;
          p.v = 58;
        }
        return true;
      case 'collect':
        p.x += p.v * dt;
        p.y = surfaceY(p.x) - 1.2;
        if ((p.tx - p.x) * p.v > 0) return true;
        this.bowl++;
        return false;
      case 'overflow':
        p.x -= p.v * dt;
        p.y = 176;
        if (p.x > INLET_X) return true;
        this.pond = Math.min(POND_MAX, this.pond + 1);
        return false;
      case 'infil':
        // slow, weaving descent through connected pore spaces
        p.y += p.v * dt;
        p.x += (p.tx - p.x) * Math.min(1, dt * 0.9) + Math.sin(p.age * 3 + p.seed * 6.28) * 6 * dt;
        if (p.y < p.ty) return true;
        this.fill[p.slot] = Math.min(1, this.fill[p.slot] + PACKET);
        return false;
      case 'deep':
        p.y += p.v * dt;
        if (p.y > substrateBottom(p.x)) p.fade -= dt * 0.3;
        return p.fade > 0;
      default:
        return false;
    }
  }
}

/* ------------------------------------------------------------------ follow one drop, in both streets */

type Path = [number, number][];
const surfacePath = (x0: number, x1: number, f: (x: number) => number): Path =>
  Array.from({ length: 13 }, (_, i) => {
    const x = x0 + ((x1 - x0) * i) / 12;
    return [x, f(x) - 1.5];
  });

export interface FollowStep { ms: number; stage: Stage; before: string; after: string; path: Record<StreetKind, Path> }

const START_X = 445;
/** the pore the followed drop settles in, and the root beside it */
const REST = SLOTS.reduce((best, s) => (Math.hypot(s.x - 724, s.y - 256) < Math.hypot(best.x - 724, best.y - 256) ? s : best), SLOTS[0]);
const REST_ROOT = NEAREST_ROOT[SLOTS.indexOf(REST)];
const inSewer: [number, number] = [SEWER.x + 2, SEWER.y + 4];

export const FOLLOW: FollowStep[] = [
  {
    ms: 2200,
    stage: 0,
    before: 'A drop lands on sealed asphalt.',
    after: 'The same drop lands on the same asphalt.',
    path: { before: [[START_X, 40], [START_X, surfaceY(START_X) - 1.5]], after: [[START_X, 40], [START_X, surfaceY(START_X) - 1.5]] },
  },
  {
    ms: 3600,
    stage: 0,
    before: 'It cannot soak in, so it runs to the drain.',
    after: 'It flows into the planted hollow.',
    path: { before: surfacePath(START_X, INLET_X, conventionalY), after: surfacePath(START_X, PLANTED.low - 8, surfaceY) },
  },
  {
    ms: 4200,
    stage: 0,
    before: 'It falls into the drain and reaches the sewer.',
    after: 'It sinks in, between the stones.',
    path: {
      before: [[INLET_X, 177], [INLET_X, 236], [546, 250], [SEWER.x + SEWER.r, SEWER.y - 4], inSewer],
      after: [[PLANTED.low - 8, surfaceY(PLANTED.low - 8)], [PLANTED.low - 4, 212], [PLANTED.low + 5, 232], [REST.x, REST.y]],
    },
  },
  {
    ms: 3600,
    stage: 1,
    before: 'The sewer carries it away from the street.',
    after: 'It is held in a small gap underground.',
    path: { before: [inSewer, inSewer], after: [[REST.x, REST.y], [REST.x, REST.y]] },
  },
  {
    ms: 4600,
    stage: 2,
    before: 'The ground below stays fairly dry.',
    after: JOURNEY_STEPS[5].text,
    path: { before: [inSewer, inSewer], after: [[REST.x, REST.y], REST_ROOT, [TREE.x, TREE.base + 4], [TREE.x, 100]] },
  },
  {
    ms: 3800,
    stage: 2,
    before: 'None of this drop is left for plants or cooling.',
    after: 'It leaves through a leaf, back into the air.',
    path: { before: [inSewer, inSewer], after: [[TREE.x, 100], [TREE.x + 8, 52], [TREE.x + 14, 24], [TREE.x + 8, 8]] },
  },
];
/** steps from here on no longer have a drop to show in the conventional street */
export const GONE_FROM = 3;

/* ------------------------------------------------------------------ shared simulation */

/** how long each stage plays before the next one begins, in seconds */
const SECONDS = [22, 12, 24];
/** how far into a stage a time-lapse stops */
const ARRIVE = [0, 0.4, 3];
/** real seconds a time-lapse takes */
const LAPSE = 1.8;
const CLOUD = -58;

export class ComparisonSim {
  before = new ConventionalWater(11);
  after = new SpongeWater(12);
  drops: Raindrop[] = [];
  /** seconds of simulated time, and within the current stage */
  time = 0;
  stage: Stage = 0;
  stageTime = 0;
  follow = -1;
  followT = 0;
  /** stage a time-lapse is running to */
  private goal: Stage | null = null;
  private speed = 1;
  /** raindrops per second, easing toward the chosen weather */
  private rate = 0;
  private acc = 0;
  private rand = rng(5);

  constructor(public level: RainLevel) {}

  /** the stage the visitor asked for, even while a time-lapse is still on its way there */
  get shown(): Stage {
    return this.goal ?? this.stage;
  }
  get progress() {
    return this.goal === null ? Math.min(1, this.stageTime / SECONDS[this.stage]) : 0;
  }
  /** later part of the last stage: the water has reached the leaves */
  get late() {
    return this.shown === 2 && this.goal === null && this.stageTime > SECONDS[2] * 0.45;
  }

  /** dry streets, and the same rain from its first drop */
  restart() {
    Object.assign(this, { before: new ConventionalWater(11), after: new SpongeWater(12), drops: [], time: 0, stage: 0, stageTime: 0, goal: null, rate: 0, acc: 0 });
    this.rand = rng(5);
  }

  /**
   * Go to a stage. The water always gets there by running the model: forward as a short time-lapse, backward by
   * starting the same rain again. With `still`, for paused or reduced motion, it arrives at once.
   */
  seek(stage: Stage, still: boolean, again = false) {
    if (stage === this.shown && !again) return;
    if (stage <= this.stage) this.restart();
    if (stage > 0) {
      let left = ARRIVE[stage] - this.stageTime;
      for (let s = this.stage; s < stage; s++) left += SECONDS[s];
      this.goal = stage;
      this.speed = left / LAPSE;
      if (still) while (this.goal !== null) this.advance(0.1);
    } else if (still) while (this.stageTime < SECONDS[0] * 0.8) this.step(1 / 30);
  }

  /** other weather: rain changes as it falls; later stages are replayed as they would have been */
  setLevel(level: RainLevel, still: boolean) {
    if (level === this.level) return;
    this.level = level;
    if (this.shown > 0 || still) this.seek(this.shown, still, true);
    else this.stageTime = 0;
  }

  /** one frame of real time */
  advance(dt: number) {
    for (let left = this.goal === null ? dt : dt * this.speed; left > 0; left -= 0.04) {
      // small steps keep the motion stable when frames are slow
      this.step(Math.min(0.04, left));
      if (this.goal !== null && this.stage === this.goal && this.stageTime >= ARRIVE[this.goal]) {
        this.goal = null;
        break;
      }
    }
  }

  private step(dt: number) {
    this.time += dt;
    this.stageTime += dt;
    // the story waits while a drop is being followed
    if (this.stage < 2 && this.stageTime >= SECONDS[this.stage] && (this.follow < 0 || this.goal !== null)) {
      this.stage++;
      this.stageTime = 0;
    }
    if (this.stage === 0) {
      this.rate += (DROPS_PER_SECOND[this.level] - this.rate) * Math.min(1, dt * 3);
      this.acc += this.rate * VISIBLE_PER_LOAD * dt;
      while (this.acc >= 1) {
        this.acc--;
        this.drops.push({ x: this.rand() * 1000, y: CLOUD - this.rand() * 14, load: this.rand() < 1 / VISIBLE_PER_LOAD });
      }
    }

    // the one rainfall: each drop lands at the same place and the same moment in both streets
    this.drops = this.drops.filter((d) => {
      d.y += FALL_SPEED * dt;
      if (d.y < SIDEWALK_TOP) return true;
      if (d.load) {
        this.before.land(d.x);
        this.after.land(d.x);
      }
      return false;
    });
    this.before.step(dt, this.stage);
    this.after.step(dt, this.stage);
  }

  /** advance the followed drop by itself */
  stepFollow(dt: number) {
    if (this.follow < 0 || this.goal !== null) return;
    this.followT += dt * 1000;
    if (this.followT >= FOLLOW[this.follow].ms + 900) this.followTo(this.follow + 1, false);
  }
  /** show a step of the followed drop, in the stage it belongs to; past the last step the story goes on */
  followTo(step: number, still: boolean) {
    this.follow = step < FOLLOW.length ? step : -1;
    // without motion each step shows where the drop ends up
    this.followT = still && this.follow >= 0 ? FOLLOW[step].ms * 0.6 : 0;
    if (this.follow >= 0) this.seek(FOLLOW[step].stage, still);
  }
}

const SIDEWALK_TOP = surfaceY(SIDEWALK.x0);

/** wetness of the pores beside each root segment: lights up the roots that can reach water */
export const rootWetness = (fill: number[], i: number) => {
  let w = 0;
  for (const k of ROOTS[i].slots) w = Math.max(w, fill[k]);
  return Math.max(0, Math.min(1, (w - 0.18) / 0.5));
};
