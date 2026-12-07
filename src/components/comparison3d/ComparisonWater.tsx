import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { DynamicDrawUsage, InstancedMesh, MathUtils, Object3D, SphereGeometry } from 'three';
import { BAND, BUILDINGS, LENGTH, PLANT_TOP, SEWER as STREET_SEWER, TREES, WIDTH } from '../beneath/data';
import { FOLLOW, GONE_FROM, pondDepth, type ComparisonSim, type StreetKind } from '../compare/waterModel';
import { INLET_X, PLANTED, SEWER, SLOTS, TREE, surfaceY } from '../section/geometry';
import { pointAlong } from '../section/paths';

const FACE = LENGTH / 2 + 0.19;
const INLET = 0.73;
const RUNOFF = '#22d3ee';
const SOIL = '#38bdf8';
const ROOT = '#34d399';
const AIR = '#d4f3e7';
const volume = new SphereGeometry(1, 8, 5);

// Align the same section events with the curb, hollow, pavers and pipe in the existing model.
const sectionAnchors = [[0, -WIDTH / 2], [170, -8.45], [300, -6.05], [SEWER.x, STREET_SEWER.x],
  [INLET_X, INLET], [PLANTED.x0, 1.09], [TREE.x, TREES[0][0]], [PLANTED.x1, 4.55], [1000, 7.5]] as const;
function streetX(x: number) {
  for (let i = 1; i < sectionAnchors.length; i++) {
    const [right, to] = sectionAnchors[i];
    if (x > right) continue;
    const [left, from] = sectionAnchors[i - 1];
    return MathUtils.lerp(from, to, MathUtils.clamp((x - left) / (right - left), 0, 1));
  }
  return sectionAnchors[sectionAnchors.length - 1][1];
}

function soilY(y: number) {
  return y < 236
    ? MathUtils.lerp(0, BAND.substrate[0], MathUtils.clamp((y - 178) / 58, 0, 1))
    : Math.max(BAND.deep[1] + 0.12, BAND.substrate[0] - (y - 236) * 0.035);
}

function waterSurface(x: number, kind: StreetKind) {
  if (kind === 'after' && x >= PLANTED.x0 && x < PLANTED.x1) {
    return 0.16 + Math.sin(Math.PI * (x - PLANTED.x0) / (PLANTED.x1 - PLANTED.x0)) * PLANT_TOP;
  }
  return 0.16;
}

function sewerY(y: number) {
  return MathUtils.lerp(0.07, STREET_SEWER.y, MathUtils.clamp((y - 177) / (SEWER.y - 177), 0, 1));
}

type Mark = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => void;

function WaterBatch({ count, color, opacity = 1, draw }: {
  count: number; color: string; opacity?: number; draw: (mark: Mark) => void;
}) {
  const mesh = useRef<InstancedMesh>(null);
  const marker = useMemo(() => new Object3D(), []);
  useLayoutEffect(() => {
    mesh.current?.instanceMatrix.setUsage(DynamicDrawUsage);
  }, []);
  useFrame(() => {
    const batch = mesh.current;
    if (!batch) return;
    let index = 0;
    draw((x, y, z, sx, sy, sz) => {
      if (index === count) return;
      marker.position.set(x, y, z);
      marker.scale.set(sx, sy, sz);
      marker.updateMatrix();
      batch.setMatrixAt(index++, marker.matrix);
    });
    batch.count = index;
    batch.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[volume, undefined, count]} frustumCulled={false}>
      <meshBasicMaterial color={color} transparent={opacity < 1} opacity={opacity} depthWrite={opacity === 1} toneMapped={false} />
    </instancedMesh>
  );
}

export function SharedRain({ sim }: { sim: ComparisonSim }) {
  return <WaterBatch count={160} color="#86daff" opacity={0.83} draw={(mark) => {
    for (const drop of sim.drops) {
      const x = streetX(drop.x);
      const scatter = Math.sin(drop.x * 82.17) * 23867.25;
      const z = (scatter - Math.floor(scatter) - 0.5) * LENGTH;
      const y = (170 - drop.y) * 0.047;
      const roof = BUILDINGS.find((b) => Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2);
      if (roof && y < roof.h + 1.34 * (1 - 2 * Math.abs(x - roof.x) / roof.w)) continue;
      mark(x, y, z, 0.036, drop.load ? 0.24 : 0.17, 0.036);
    }
  }} />;
}

function FollowedDrop({ sim, kind }: { sim: ComparisonSim; kind: StreetKind }) {
  return <WaterBatch count={1} color="#edfeff" draw={(mark) => {
    const step = FOLLOW[sim.follow];
    if (!step || (kind === 'before' && sim.follow >= GONE_FROM)) return;
    const t = Math.min(1, sim.followT / step.ms);
    if (sim.follow === FOLLOW.length - 1 && t === 1) return;
    const [x, y] = pointAlong(step.path[kind], t * t * (3 - 2 * t));
    if (sim.follow === 0) {
      mark(streetX(x), Math.max(0.17, (surfaceY(x) - y) * 0.047), FACE, 0.19, 0.25, 0.19);
    } else if (sim.follow === 1) {
      mark(streetX(x), waterSurface(x, kind), FACE, 0.21, 0.16, 0.21);
    } else if (kind === 'before') {
      mark(streetX(x), sewerY(y), FACE, 0.21, 0.16, 0.21);
    } else {
      const height = y >= 194 ? soilY(y) : (194 - y) * 0.054;
      const z = sim.follow < 4 ? FACE : MathUtils.lerp(FACE, TREES[1][1], MathUtils.smoothstep(194 - y, 0, 94));
      mark(streetX(x), height, z, 0.21, 0.18, 0.21);
    }
  }} />;
}

export function StreetWater({ sim, kind }: { sim: ComparisonSim; kind: StreetKind }) {
  return (
    <>
      <WaterBatch count={420} color={RUNOFF} opacity={0.92} draw={(mark) => {
        const street = sim[kind];
        for (const p of street.ps) {
          const x = streetX(p.x);
          const z = (p.seed - 0.5) * (LENGTH - 0.6);
          switch (p.k) {
            case 'runoff':
            case 'collect':
            case 'overflow':
              mark(x, waterSurface(p.x, kind), z, 0.21, 0.056, 0.071);
              break;
            case 'pipe':
              mark(x, Math.max(0.18, (170 - p.y) * 0.047), z, 0.054, 0.19, 0.052);
              break;
            case 'sewer':
              mark(x, sewerY(p.y), FACE, 0.12, 0.13, 0.09);
              break;
          }
        }
      }} />
      <WaterBatch count={420} color={SOIL} draw={(mark) => {
        for (const p of sim[kind].ps) {
          if (p.k !== 'infil' && p.k !== 'deep') continue;
          mark(streetX(p.x), soilY(p.y), FACE, 0.085 * p.fade, 0.14 * p.fade, 0.085 * p.fade);
        }
      }} />
      <WaterBatch count={2} color="#53c8f5" opacity={0.68} draw={(mark) => {
        const pond = pondDepth(sim[kind].pond) / 15;
        if (pond > 0) mark(INLET - 0.15, 0.11, 0, 0.25 + pond, 0.04, 7.7 * Math.sqrt(pond));
        if (kind === 'after' && sim.after.bowlLevel > 0.03) {
          const spread = Math.sqrt(sim.after.bowlLevel);
          mark(2.8, 0.02 + 0.1 * spread, 0, 1.4 * spread, 0.04, 7.65 * spread);
        }
      }} />
      {kind === 'after' && (
        <>
          <WaterBatch count={SLOTS.length} color={SOIL} opacity={0.68} draw={(mark) => {
            SLOTS.forEach((slot, i) => {
              const wet = sim.after.fill[i] - 0.12;
              if (wet <= 0) return;
              const size = Math.sqrt(wet) * 0.26;
              mark(streetX(slot.x), soilY(slot.y), FACE + 0.014, size * 1.4, size, 0.06);
            });
          }} />
          <WaterBatch count={16} color={ROOT} draw={(mark) => {
            const activity = sim.after.drinking;
            if (sim.stage < 2 || activity < 0.05) return;
            const [x, z] = TREES[1];
            for (let i = 0; i < 14; i++) {
              const t = (i / 14 + sim.time * 0.16) % 1;
              const size = 0.04 + activity * 0.13;
              mark(x + 0.16 - 0.23 * t, 0.06 + 4.5 * t, z + 0.17, size, size * 1.8, size);
            }
            mark(x + 0.15, BAND.roots[0] - 0.37, FACE, 0.2 * activity, 0.12, 0.1);
          }} />
          <WaterBatch count={12} color={AIR} opacity={0.65} draw={(mark) => {
            if (!sim.late || sim.after.drinking < 0.05) return;
            for (const [x, z] of TREES) {
              for (let i = 0; i < 6; i++) {
                const t = (i / 6 + sim.time * 0.3) % 1;
                mark(x + (i - 2.5) * 0.33 + t * 0.44, 5.9 + 1.6 * t, z + (i % 3 - 1) * 0.7, 0.055, 0.14, 0.05);
              }
            }
          }} />
        </>
      )}
      <FollowedDrop sim={sim} kind={kind} />
    </>
  );
}
