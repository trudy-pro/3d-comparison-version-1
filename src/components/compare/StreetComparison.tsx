import { useCallback, useEffect, useRef, useState } from 'react';
import type { RainLevel } from '../../rain';
import { CompareStreets3D } from '../comparison3d/CompareStreets3D';
import { ThemeToggle } from '../ThemeToggle';
import { ConventionalStreet } from './ConventionalStreet';
import { message, type Selection } from './content';
import { PlaybackControls } from './PlaybackControls';
import { SciencePanel } from './SciencePanel';
import { SpongeCityStreet } from './SpongeCityStreet';
import { StageTimeline } from './StageTimeline';
import type { Draw } from './WaterFlowAnimation';
import { ComparisonSim, type Stage, type StreetKind } from './waterModel';
import { WeatherPicker } from './WeatherPicker';
import './compare.css';

type View = 'before' | 'compare' | 'after';
const VIEWS: [View, string][] = [['before', 'Conventional'], ['compare', 'Compare'], ['after', 'Sponge city']];

/** What the interface needs to know about the simulation; everything else is drawn straight from it. */
interface Snapshot { stage: Stage; late: boolean; follow: number; limit: Record<StreetKind, boolean> }
const read = (sim: ComparisonSim): Snapshot => ({
  stage: sim.shown,
  late: sim.late,
  follow: sim.follow,
  limit: { before: sim.shown === 0 && sim.before.pond > 40, after: sim.shown === 0 && sim.after.overflowing > 0.35 },
});
const same = (a: Snapshot, b: Snapshot) =>
  a.stage === b.stage && a.late === b.late && a.follow === b.follow && a.limit.before === b.limit.before && a.limit.after === b.limit.after;

interface Props {
  threeDimensional?: boolean;
  level: RainLevel;
  onLevel: (level: RainLevel) => void;
  /** links to other views: each is shown only when its function is provided */
  onSection?: () => void;
  onFlowsOnMap?: () => void;
  onUnderground?: () => void;
  onClose?: () => void;
}

export function StreetComparison({ threeDimensional = false, level, onLevel, onSection, onFlowsOnMap, onUnderground, onClose }: Props) {
  const [sim] = useState(() => new ComparisonSim(level));
  const [view, setView] = useState<View>('compare');
  const [selection, setSelection] = useState<Selection | null>(null);
  const [paused, setPaused] = useState(false);
  const [science, setScience] = useState(false);
  const [snap, setSnap] = useState(() => read(sim));
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const heading = useRef<HTMLHeadingElement>(null);
  const draws = useRef(new Set<Draw>());
  /** without motion, or while paused, every change arrives as a still picture */
  const still = paused || reduced;

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(preference.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);

  const register = useCallback((draw: Draw) => {
    draws.current.add(draw);
    draw();
    return () => void draws.current.delete(draw);
  }, []);
  const refresh = useCallback(() => {
    draws.current.forEach((draw) => draw());
    const next = read(sim);
    setSnap((now) => (same(now, next) ? now : next));
  }, [sim]);

  /* one clock for both streets */
  useEffect(() => {
    if (still || science) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      sim.advance(dt);
      sim.stepFollow(dt);
      refresh();
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [still, science, refresh, sim]);

  useEffect(() => {
    sim.setLevel(level, still);
    refresh();
  }, [level, still, refresh, sim]);

  useEffect(() => {
    if (!reduced) return;
    sim.seek(sim.shown, true, true);
    refresh();
  }, [reduced, refresh, sim]);

  useEffect(() => {
    const opener = document.activeElement;
    return () => {
      if (opener instanceof HTMLElement && opener !== document.body) requestAnimationFrame(() => opener.focus({ preventScroll: true }));
    };
  }, []);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [threeDimensional]);

  const goTo = (stage: Stage) => {
    sim.follow = -1;
    sim.seek(stage, still);
    refresh();
  };
  const restart = () => {
    sim.follow = -1;
    sim.seek(0, reduced, true);
    setPaused(false);
    setSelection(null);
    refresh();
  };
  const follow = (step: number) => {
    setSelection(null);
    setPaused(false);
    sim.followTo(step, reduced);
    refresh();
  };
  const endFollow = () => {
    sim.follow = -1;
    refresh();
  };

  const links = ([['Street section', onSection], ['Water flows on map', onFlowsOnMap], ['Underground layers in 3D', onUnderground], ['Return to map', onClose]] as const).filter(([, go]) => go);
  const street = (kind: StreetKind) => ({
    sim, register, selection, level, onSelect: setSelection, stage: snap.stage, step: snap.follow,
    text: message(kind, snap.stage, snap.limit[kind], snap.late),
  });

  return (
    <main className={`cmp ${still ? 'is-still' : ''} ${threeDimensional ? 'is-3d' : ''}`} aria-labelledby="cmp-title" onKeyDown={(event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      if (snap.follow >= 0) endFollow();
      else if (selection) setSelection(null);
      else onClose?.();
    }}>
      <div className="cmp-page">
        <header className="cmp-head">
          <div>
            <p className="eyebrow">Sponge City Lab · Basel</p>
            <h1 id="cmp-title" ref={heading} tabIndex={-1}>Where does the rain go?</h1>
            <p>Discover how a street can absorb, store and reuse rainwater.</p>
          </div>
          <div className="cmp-head__side">
            <div className="cmp-head__links">
              {links.length > 0 && (
                <details className="cmp-more">
                  <summary>More views</summary>
                  <nav aria-label="More views">{links.map(([name, go]) => <button key={name} type="button" onClick={go}>{name}</button>)}</nav>
                </details>
              )}
              <nav className="cmp-nav" aria-label="Street exploration">
                <a href="#cutaway">Street cutaway</a>
                {threeDimensional ? <a href="#compare-2d">2D comparison</a> : <a href="#compare-3d">3D comparison</a>}
              </nav>
              <ThemeToggle />
            </div>
            {!threeDimensional && <div className="segmented" role="group" aria-label="Streets shown">
              {VIEWS.map(([key, name]) => <button key={key} type="button" aria-pressed={view === key} className={view === key ? 'on' : ''} onClick={() => setView(key)}>{name}</button>)}
            </div>}
          </div>
        </header>

        <StageTimeline sim={sim} register={register} stage={snap.stage} onStage={goTo} />

        {threeDimensional ? (
          <CompareStreets3D sim={sim} register={register} reduced={reduced} stage={snap.stage} step={snap.follow} selection={selection}
            onSelect={setSelection} messages={{ before: street('before').text, after: street('after').text }} />
        ) : (
          <div className={`cmp-streets is-${view}`}>
            <ConventionalStreet {...street('before')} hidden={view === 'after'} />
            <SpongeCityStreet {...street('after')} hidden={view === 'before'} />
          </div>
        )}

        <div className="cmp-controls">
          <PlaybackControls
            paused={paused} still={reduced} following={snap.follow >= 0}
            onPause={() => setPaused(!paused)} onRestart={restart}
            onFollow={() => follow(0)} onNext={() => follow(snap.follow + 1)} onEndFollow={endFollow}
          />
          <WeatherPicker level={level} onLevel={onLevel} />
        </div>

        <footer className="cmp-foot">
          <p>{threeDimensional ? 'Conceptual cutaway · Not to scale.' : 'Select any part of a street to explore it.'} <span>A simplified illustration, not a prediction.</span></p>
          <button type="button" onClick={() => setScience(true)}>Explore the science</button>
        </footer>
      </div>
      <SciencePanel threeDimensional={threeDimensional} open={science} onClose={() => setScience(false)} level={level} stage={snap.stage} />
    </main>
  );
}
