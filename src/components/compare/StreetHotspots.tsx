import { useState } from 'react';
import { BUILDING, DOWNPIPE_X, INLET_X, PAVERS, PLANTED, ROOTS, ROOTZONE, SEWER, SIDEWALK, STREET, SUBSTRATE, TREE, substrateBottom, substrateTop, surfaceY } from '../section/geometry';
import { band, line } from '../section/paths';
import { PARTS, type PartId, type Selection } from './content';
import { SCENE, VIEW_BOX } from './scene';
import { conventionalY, type StreetKind } from './waterModel';

/** clickable area and the spot that marks it */
interface Spot { d: string; at: [number, number] }
const circle = (x: number, y: number, r: number) => `M${x - r} ${y} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;
const ellipse = (x: number, y: number, rx: number, ry: number) => `M${x - rx} ${y} a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0`;

const drain: Spot = { d: `M${INLET_X - 13} 172 H${INLET_X + 11} V240 H${INLET_X - 13} Z`, at: [INLET_X, 214] };
const sewer: Spot = { d: circle(SEWER.x, SEWER.y, 27), at: [SEWER.x, SEWER.y] };
const SPOTS: Record<StreetKind, Partial<Record<PartId, Spot>>> = {
  before: {
    soil: { d: band(BUILDING.x0, 1000, () => 232, () => 388), at: [800, 316] },
    surface: { d: band(SIDEWALK.x0, 1000, (x) => conventionalY(x) - 14, (x) => conventionalY(x) + 24), at: [400, 187] },
    sewer,
    drain,
  },
  after: {
    soil: { d: band(BUILDING.x0, 1000, (x) => (x < SUBSTRATE.x0 ? 232 : substrateBottom(x)), () => 388), at: [800, 348] },
    surface: { d: band(SIDEWALK.x0, STREET.x1 - 6, (x) => surfaceY(x) - 14, (x) => surfaceY(x) + 24), at: [400, 187] },
    sewer,
    storage: { d: band(SUBSTRATE.x0, SUBSTRATE.x1, substrateTop, substrateBottom), at: [862, 252] },
    roots: { d: ellipse(ROOTZONE.cx, 254, 104, 42), at: [TREE.x + 46, 250] },
    paving: { d: band(PAVERS.x0, PAVERS.x1, () => 162, () => 194), at: [900, 181] },
    hollow: { d: band(PLANTED.x0, PLANTED.x1, () => 164, (x) => surfaceY(x) + 20), at: [656, 190] },
    drain,
    tree: { d: `${circle(TREE.x + 4, 74, 45)} ${circle(TREE.x - 30, 92, 29)} ${circle(TREE.x + 38, 90, 31)} M${TREE.x - 9} 100 h18 v66 h-18 Z`, at: [TREE.x + 4, 72] },
  },
};

/* whole journeys of the water, lit when one of their parts is selected */
const toDrain = `M${DOWNPIPE_X} ${BUILDING.roof} V166 ${line(DOWNPIPE_X, INLET_X, (x) => surfaceY(x) - 3).replace('M', 'L')} V234 Q${INLET_X - 40} 250 ${SEWER.x + SEWER.r} ${SEWER.y - 4}`;
const toHollow = `M${DOWNPIPE_X} ${BUILDING.roof} V166 ${line(DOWNPIPE_X, PLANTED.low - 20, (x) => surfaceY(x) - 3).replace('M', 'L')} Q${PLANTED.low - 12} 226 ${PLANTED.low - 34} 278`;
const spill = `M${PLANTED.x0 + 40} 184 Q${PLANTED.x0 + 4} 166 ${INLET_X} 177 V234 Q${INLET_X - 40} 250 ${SEWER.x + SEWER.r} ${SEWER.y - 4}`;
const throughPaving = [850, 890, 930, 970].map((x) => `M${x} 150 V176 q-8 40 0 102`).join(' ');
// roots are drawn outward from the trunk, so their light runs backward
const intoRoots = ROOTS.filter((root) => root.level < 2).map((root) => root.d).join(' ');
const intoAir = `M${TREE.x} ${TREE.base + 4} V98 M${TREE.x} 98 Q${TREE.x} 70 ${TREE.x - 34} 64 V10 M${TREE.x} 98 Q${TREE.x + 4} 60 ${TREE.x + 6} 26 V-22 M${TREE.x} 98 Q${TREE.x + 4} 70 ${TREE.x + 42} 62 V10`;
const JOURNEY: Record<StreetKind, Partial<Record<PartId, { d: string; tone?: 'root'; inward?: boolean }[]>>> = {
  before: {
    surface: [{ d: toDrain }, { d: `${line(INLET_X, 996, (x) => conventionalY(x) - 3)}`, inward: true }],
    drain: [{ d: toDrain }],
    sewer: [{ d: toDrain }],
  },
  after: {
    surface: [{ d: toHollow }],
    hollow: [{ d: toHollow }],
    paving: [{ d: throughPaving }],
    storage: [{ d: toHollow }, { d: throughPaving }],
    roots: [{ d: intoRoots, tone: 'root', inward: true }, { d: intoAir, tone: 'root' }],
    tree: [{ d: intoRoots, tone: 'root', inward: true }, { d: intoAir, tone: 'root' }],
    drain: [{ d: spill }],
    sewer: [{ d: spill }],
  },
};

/** The parts of the drawing a visitor can point at: they glow on hover and focus, and open with a click. */
export function StreetHotspots({ kind, selected, onSelect }: {
  kind: StreetKind;
  selected: PartId | null;
  onSelect: (selection: Selection | null) => void;
}) {
  const [near, setNear] = useState<PartId | null>(null);
  const named = PARTS[kind].find((part) => part.id === near);
  const spot = named && SPOTS[kind][named.id];
  const toggle = (id: PartId) => onSelect(selected === id ? null : { kind, id });
  return (
    <>
      <svg viewBox={VIEW_BOX} className="cmp-spots" role="group" aria-label={kind === 'before' ? 'Parts of the conventional street' : 'Parts of the sponge-city street'}>
        {selected && JOURNEY[kind][selected]?.map(({ d, tone, inward }, i) => (
          <g key={`${selected}-${i}`} className={`cmp-journey ${tone ? 'is-root' : ''} ${inward ? 'is-inward' : ''}`}><path d={d} /><path d={d} /></g>
        ))}
        {PARTS[kind].map(({ id, name }) => {
          const { d, at } = SPOTS[kind][id]!;
          return (
            <g
              key={id} className={`is-${id}`} role="button" tabIndex={0} aria-label={name} aria-pressed={selected === id}
              onClick={() => toggle(id)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                toggle(id);
              }}
              onPointerEnter={(event) => event.pointerType === 'mouse' && setNear(id)} onPointerLeave={() => setNear(null)}
              onFocus={(event) => event.currentTarget.matches(':focus-visible') && setNear(id)} onBlur={() => setNear(null)}
            >
              <path d={d} />
              <circle cx={at[0]} cy={at[1]} r="9" />
              <circle cx={at[0]} cy={at[1]} r="3.4" />
            </g>
          );
        })}
      </svg>
      {named && spot && (
        <span className="cmp-name" aria-hidden="true" style={{ left: `${((spot.at[0] - SCENE.x) / SCENE.w) * 100}%`, top: `${((spot.at[1] - SCENE.y) / SCENE.h) * 100}%` }}>{named.name}</span>
      )}
    </>
  );
}
