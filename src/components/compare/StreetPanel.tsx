import type { ReactNode } from 'react';
import { ContextMessage } from './ContextMessage';
import { PARTS, type Selection } from './content';
import { SCENE, VIEW_BOX } from './scene';
import { StreetHotspots } from './StreetHotspots';
import { WaterFlowAnimation, type Draw } from './WaterFlowAnimation';
import type { ComparisonSim, Stage, StreetKind } from './waterModel';

export interface StreetProps {
  sim: ComparisonSim;
  register: (draw: Draw) => () => void;
  selection: Selection | null;
  onSelect: (selection: Selection | null) => void;
  stage: Stage;
  level: number;
  /** what is happening right now, in one sentence */
  text: string;
  /** step of the followed drop, -1 when not following */
  step: number;
  hidden: boolean;
}

/** Frame shared by both streets: name, drawing, water, explorable parts and one line of text. */
export function StreetPanel({ kind, title, label, children, sim, register, selection, onSelect, stage, level, text, step, hidden }: StreetProps & {
  kind: StreetKind;
  title: string;
  label: string;
  children: ReactNode;
}) {
  const part = step < 0 && selection?.kind === kind ? PARTS[kind].find(({ id }) => id === selection.id) : undefined;
  return (
    <section className={`cmp-street cmp-street--${kind}`} aria-label={title} hidden={hidden}>
      <h2>{title}</h2>
      <div className={`cmp-scene is-stage-${stage} is-rain-${level} ${part ? 'has-part' : ''}`}>
        <svg viewBox={VIEW_BOX} className={`xsec ${part?.focus ? `has-focus focus-${part.focus}` : ''}`} role="img" aria-label={label}>
          {children}
          <rect className="cmp-zenith" x={SCENE.x} y={SCENE.y} width={SCENE.w} height={-SCENE.y + 0.5} />
          {/* the weather above: clouds gather with the rain, and the sun returns in the days after */}
          <defs>
            <radialGradient id={`cmp-${kind}-sun`}>
              <stop offset="0" stopColor="#fde9b8" stopOpacity="0.95" />
              <stop offset="0.2" stopColor="#fde9b8" stopOpacity="0.95" />
              <stop offset="0.23" stopColor="#fbd38d" stopOpacity="0.4" />
              <stop offset="1" stopColor="#fbd38d" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle className="cmp-sun" cx="450" cy="6" r="140" fill={`url(#cmp-${kind}-sun)`} />
          <g className="cmp-clouds">
            {[[250, 0], [470, 1], [880, 2]].map(([x, i]) => (
              <path key={x} style={{ animationDelay: `${i * -5}s` }} d={`M${x - 70} ${SCENE.y - 6} h150 q6 22 -20 24 q-12 16 -36 8 q-24 14 -44 -4 q-44 2 -50 -28 Z`} />
            ))}
          </g>
        </svg>
        <WaterFlowAnimation sim={sim} kind={kind} register={register} />
        {step < 0 && <StreetHotspots kind={kind} selected={part?.id ?? null} onSelect={onSelect} />}
      </div>
      <ContextMessage kind={kind} text={text} part={part} step={step} />
    </section>
  );
}
