import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { LAYERS, SLABS, type SlabKey } from '../beneath/data';
import { ContextMessage } from '../compare/ContextMessage';
import { PARTS, type Selection } from '../compare/content';
import type { ComparisonSim, Stage, StreetKind } from '../compare/waterModel';
import type { ViewCommand } from './ComparisonScene';
import './compare3d.css';

const ComparisonScene = lazy(() => import('./ComparisonScene'));
const NARROW = '(max-width: 620px)';
const STREETS = [['before', 'Conventional street'], ['after', 'Sponge-city street']] as const;
const GROUND_LAYERS = LAYERS.filter(({ key }) => key !== 'water');
const CAMERA_KEYS: Partial<Record<string, ViewCommand>> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', '+': 'near', '=': 'near', '-': 'far', Home: 'reset',
};

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed
      ? <p className="compare3d-loading" role="status">3D is unavailable in this browser. Use the 2D comparison to see the water move.</p>
      : this.props.children;
  }
}

interface Props {
  sim: ComparisonSim;
  register: (draw: () => void) => () => void;
  reduced: boolean;
  stage: Stage;
  step: number;
  selection: Selection | null;
  onSelect: (selection: Selection | null) => void;
  messages: Record<StreetKind, string>;
}

export function CompareStreets3D({ sim, register, reduced, stage, step, selection, onSelect, messages }: Props) {
  const command = useRef<((command: ViewCommand) => void) | null>(null);
  const [stacked, setStacked] = useState(() => matchMedia(NARROW).matches);
  const [layer, setLayer] = useState<SlabKey | null>(null);
  const layerInfo = GROUND_LAYERS.find(({ key }) => key === layer);

  useEffect(() => {
    const query = matchMedia(NARROW);
    const update = () => setStacked(query.matches);
    query.addEventListener('change', update);
    update();
    return () => query.removeEventListener('change', update);
  }, []);

  return (
    <section className="compare3d" aria-label="Conventional and sponge-city comparison" onKeyDown={(event) => {
      if (event.defaultPrevented || event.key !== 'Escape' || !layer) return;
      event.stopPropagation();
      setLayer(null);
    }}>
      <div className="compare3d-layer">
        <label>
          Ground layer
          <select value={layer ?? ''} aria-describedby="compare3d-layer-description" onChange={(event) => {
            const next = SLABS.find((key) => key === event.currentTarget.value) ?? null;
            if (next) onSelect(null);
            setLayer(next);
          }}>
            <option value="">All layers</option>
            {GROUND_LAYERS.map(({ key, name }) => <option key={key} value={key}>{name}</option>)}
          </select>
        </label>
        <p id="compare3d-layer-description" aria-live="polite">
          {layerInfo ? <><strong>Sponge-city cutaway</strong> · {layerInfo.text}</> : 'Highlight the same layer in both streets.'}
        </p>
      </div>
      <div className={`compare3d-stage is-stage-${stage}`}>
        <div className="compare3d-titles">
          {STREETS.map(([kind, title]) => <h2 key={kind} className={`compare3d-title is-${kind}`}>{title}</h2>)}
        </div>
        <div className="compare3d-canvas" tabIndex={0} role="region" aria-label="Synchronized 3D street views" aria-describedby="compare3d-gestures"
          onKeyDown={(event) => {
            const action = CAMERA_KEYS[event.key];
            if (!action) return;
            event.preventDefault();
            command.current?.(action);
          }}>
          <SceneBoundary>
            <Suspense fallback={<p className="compare3d-loading" role="status">Loading the 3D streets…</p>}>
              <ComparisonScene sim={sim} register={register} selection={selection} layer={layer} reduced={reduced} stacked={stacked} command={command} />
            </Suspense>
          </SceneBoundary>
        </div>
      </div>
      <div className="compare3d-context">
        {STREETS.map(([kind, title]) => {
          const part = selection?.kind === kind ? PARTS[kind].find(({ id }) => id === selection.id) : undefined;
          return (
            <section key={kind} className={`cmp-street cmp-street--${kind}`} aria-label={`${title} explanation`}>
              <ContextMessage kind={kind} text={messages[kind]} part={part} step={step} />
              {step < 0 && (
                <details open={part ? true : undefined} className="compare3d-parts">
                  <summary>Explore features</summary>
                  <div role="group" aria-label={`${title} features`}>
                    {PARTS[kind].map(({ id, name }) => (
                      <button key={id} type="button" aria-pressed={part?.id === id}
                        onClick={() => {
                          setLayer(null);
                          onSelect(part?.id === id ? null : { kind, id });
                        }}>{name}</button>
                    ))}
                  </div>
                </details>
              )}
            </section>
          );
        })}
      </div>
      <div className="compare3d-camera">
        <p id="compare3d-gestures"><span>Drag to rotate · Scroll or pinch to zoom</span><span className="cmp-sr">. Use the arrow keys to rotate, plus and minus to zoom, and Home to reset.</span></p>
        <button type="button" onClick={() => command.current?.('reset')}>Reset view</button>
      </div>
    </section>
  );
}
