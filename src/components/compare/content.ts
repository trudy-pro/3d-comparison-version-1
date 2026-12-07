import type { LayerId } from '../section/geometry';
import type { Stage, StreetKind } from './waterModel';

/* ------------------------------------------------------------------ one short message at a time */

export const STAGES = ['While it rains', 'After the rain', 'Hours to days later'] as const;
export const WEATHER = ['Light rain', 'Steady rain', 'Heavy rain'] as const;

const MESSAGE: Record<StreetKind, Record<Stage, string>> = {
  before: {
    0: 'Rainwater quickly flows into the drain.',
    1: 'The last of the rain drains away.',
    2: 'The street is dry again. Little water stayed behind.',
  },
  after: {
    0: 'The street absorbs and stores rainwater.',
    1: 'Water stays underground, between the stones.',
    2: 'Stored water helps trees during dry periods.',
  },
};
/** what heavy rain changes once each street reaches its limit */
const AT_LIMIT: Record<StreetKind, string> = {
  before: 'The drain cannot keep up. Water collects on the street.',
  after: 'The ground is almost full. Excess water may overflow into the drain.',
};
const AT_THE_LEAVES = 'Trees release water into the air, helping cool their surroundings.';

export const message = (kind: StreetKind, stage: Stage, atLimit: boolean, late: boolean) =>
  atLimit ? AT_LIMIT[kind] : kind === 'after' && stage === 2 && late ? AT_THE_LEAVES : MESSAGE[kind][stage];

/* ------------------------------------------------------------------ parts of the street to explore */

export type PartId = 'surface' | 'drain' | 'sewer' | 'soil' | 'hollow' | 'paving' | 'storage' | 'roots' | 'tree';
export interface Part { id: PartId; name: string; text: string; focus: LayerId | 'infra' | null }
export interface Selection { kind: StreetKind; id: PartId }

/** listed from back to front, so small parts stay clickable on top of large ones */
export const PARTS: Record<StreetKind, Part[]> = {
  before: [
    { id: 'soil', name: 'Ground', text: 'Packed down and covered, so very little rain gets in.', focus: 'deep' },
    { id: 'surface', name: 'Sealed street', text: 'Rain cannot soak in here. It runs to the drain.', focus: 'surface' },
    { id: 'sewer', name: 'Sewer', text: 'Carries the rain away from the street.', focus: 'infra' },
    { id: 'drain', name: 'Drain', text: 'Collects water from the street. In heavy rain it can be too slow.', focus: 'infra' },
  ],
  after: [
    { id: 'soil', name: 'Deeper ground', text: 'Some water may sink further. How much depends on the place.', focus: 'deep' },
    { id: 'surface', name: 'Sealed street', text: 'The road is still sealed, but it leads rain to the planted hollow.', focus: 'surface' },
    { id: 'sewer', name: 'Sewer', text: 'The same pipe as before. It has less rain to carry.', focus: 'infra' },
    { id: 'storage', name: 'Underground storage', text: 'Gaps between the stones hold water and leave room for roots.', focus: 'substrate' },
    { id: 'roots', name: 'Roots', text: 'Roots drink some of the water stored around them.', focus: 'rootzone' },
    { id: 'paving', name: 'Open paving', text: 'Rain slips through the joints into the ground below.', focus: 'surface' },
    { id: 'hollow', name: 'Planted hollow', text: 'Catches rain and lets it sink in slowly.', focus: 'planted' },
    { id: 'drain', name: 'Overflow drain', text: 'When the ground is full, extra water leaves this way.', focus: 'infra' },
    { id: 'tree', name: 'Tree', text: 'Lifts water from its roots to its leaves and releases it into the air.', focus: null },
  ],
};

/* ------------------------------------------------------------------ explore the science */

export const TERMS: [string, string][] = [
  ['Surface runoff', 'Rain that cannot soak in and flows along the surface.'],
  ['Infiltration', 'Water sinking from the surface into the soil.'],
  ['Retention', 'Water held for a while in the pores of the tree substrate, a mix of stones and soil.'],
  ['Saturation', 'The pores are full, so the ground can take in little more water.'],
  ['Root uptake', 'Plants drawing water from the soil through their roots.'],
  ['Evapotranspiration', 'Water returning to the air from damp soil and through leaves. It uses heat, which can cool the air nearby.'],
];

export const ASSUMPTIONS = [
  'Both streets receive exactly the same raindrops, at the same place and moment.',
  'Time is compressed. Draining takes minutes to hours, while root uptake and evapotranspiration take hours to days.',
  'Rain, flow and storage values are chosen to make the processes visible. They are not measurements.',
  'The conventional street is an illustrative baseline, not a record of how Therwilerstrasse looked.',
  'A sponge-city street eases the load on the drain. It cannot prevent all flooding, and its effect depends on the rain, soil, planting and upkeep.',
];

export const COMPARISON_DISCLAIMER =
  'Conceptual visualization of conventional and sponge-city rainwater movement. Underground geometry, water pathways and behaviour are simplified and are not site-specific engineering predictions.';

/* ------------------------------------------------------------------ qualitative comparison */

/** [strength of the marker 0..3, wording] */
type Cell = [0 | 1 | 2 | 3, string];
export interface Row {
  name: string;
  /** during rain, by intensity: light, moderate, extreme */
  rain: Record<StreetKind, [Cell, Cell, Cell]>;
  later: Record<StreetKind, Cell>;
}
export const ROWS: Row[] = [
  {
    name: 'Surface runoff',
    rain: { before: [[2, 'Present'], [3, 'High'], [3, 'Very high']], after: [[1, 'Low'], [1, 'Reduced'], [2, 'Increased']] },
    later: { before: [0, 'Drained away'], after: [0, 'Soaked in'] },
  },
  {
    name: 'Soil infiltration',
    rain: { before: [[1, 'Limited'], [1, 'Limited'], [1, 'Limited']], after: [[2, 'Present'], [3, 'Increased'], [2, 'High, then slows']] },
    later: { before: [0, 'Limited'], after: [1, 'Continues slowly'] },
  },
  {
    name: 'Water retention',
    rain: { before: [[0, 'Not present'], [0, 'Not present'], [0, 'Not present']], after: [[1, 'Low'], [2, 'Increased'], [3, 'Near its limit']] },
    later: { before: [0, 'Not present'], after: [2, 'Water remains'] },
  },
  {
    name: 'Root uptake',
    rain: { before: [[0, 'Not present'], [0, 'Not present'], [0, 'Not present']], after: [[1, 'Slow'], [1, 'Slow'], [1, 'Slow']] },
    later: { before: [0, 'Not present'], after: [2, 'Increased'] },
  },
  {
    name: 'Sewer inflow',
    rain: { before: [[2, 'Present'], [3, 'High'], [3, 'At capacity']], after: [[1, 'Low'], [1, 'Reduced'], [2, 'Rises with overflow']] },
    later: { before: [0, 'Ends quickly'], after: [0, 'Low'] },
  },
  {
    name: 'Evapotranspiration',
    rain: { before: [[0, 'Limited'], [0, 'Limited'], [0, 'Limited']], after: [[1, 'Low'], [1, 'Low'], [1, 'Low']] },
    later: { before: [0, 'Limited'], after: [2, 'Increased'] },
  },
  {
    name: 'Potential surface flooding',
    rain: { before: [[0, 'Low'], [1, 'Possible'], [3, 'High']], after: [[0, 'Low'], [0, 'Low'], [1, 'Reduced, still possible']] },
    later: { before: [0, 'Recedes'], after: [0, 'Recedes'] },
  },
];
