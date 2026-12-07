import { useEffect, useRef } from 'react';
import { STAGES } from './content';
import { StageIllustration } from './StageIllustration';
import type { Draw } from './WaterFlowAnimation';
import type { ComparisonSim, Stage } from './waterModel';

/** The story in three pictures. Choosing one moves both streets there. */
export function StageTimeline({ sim, register, stage, onStage }: {
  sim: ComparisonSim;
  register: (draw: Draw) => () => void;
  stage: Stage;
  onStage: (stage: Stage) => void;
}) {
  const bars = useRef<(HTMLElement | null)[]>([]);
  // progress follows the simulation clock directly, without rendering the page again every frame
  useEffect(() => register(() => {
    bars.current.forEach((bar, i) => {
      if (bar) bar.style.transform = `scaleX(${i < sim.shown ? 1 : i === sim.shown ? sim.progress.toFixed(3) : 0})`;
    });
  }), [register, sim]);
  return (
    <ol className="cmp-stages" aria-label="Moments of the story">
      {STAGES.map((name, i) => (
        <li key={name}>
          <button type="button" className={i === stage ? 'on' : ''} aria-current={i === stage ? 'step' : undefined} onClick={() => onStage(i as Stage)}>
            <StageIllustration stage={i as Stage} />
            <b>{name}</b>
            <span className="cmp-progress" aria-hidden="true"><i ref={(bar) => { bars.current[i] = bar; }} /></span>
          </button>
        </li>
      ))}
    </ol>
  );
}
