import { useEffect, useRef } from 'react';
import type { RainLevel } from '../../rain';
import { ComparisonSummary } from './ComparisonSummary';
import { ASSUMPTIONS, COMPARISON_DISCLAIMER, TERMS } from './content';
import type { Stage } from './waterModel';

/** Everything that explains rather than shows. Closed until a visitor asks for it. */
export function SciencePanel({ threeDimensional, open, onClose, level, stage }: { threeDimensional?: boolean; open: boolean; onClose: () => void; level: RainLevel; stage: Stage }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref} className="cmp-science" aria-labelledby="cmp-science-title" onClose={onClose}
      onKeyDown={(event) => event.stopPropagation()}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div>
        <header>
          <h2 id="cmp-science-title">Explore the science</h2>
          <button type="button" onClick={onClose} aria-label="Close">✕</button>
        </header>
        <p className="cmp-science__lead">This is a picture of how the processes work, not a forecast for a real street.</p>
        <section>
          <h3>Reading the water</h3>
          <ul className="cmp-key">
            <li><i className="runoff" /> Solid light blue: water flowing on the surface or in pipes</li>
            <li><i className="sink" /> {threeDimensional ? 'Blue drops in the cutaway: water sinking into the ground' : 'Dashed light blue: water sinking into the ground'}</li>
            <li><i className="stored" /> {threeDimensional ? 'Clusters of blue pockets: water stored underground' : 'Blue area: water stored underground'}</li>
            <li><i className="root" /> {threeDimensional ? 'Green markers: water moving through roots and tree' : 'Green line: water moving through roots and tree'}</li>
            <li><i className="air" /> Pale wisps: water returning to the air</li>
          </ul>
        </section>
        <ComparisonSummary level={level} stage={stage} />
        <section>
          <h3>Words</h3>
          <dl>{TERMS.map(([term, text]) => <div key={term}><dt>{term}</dt><dd>{text}</dd></div>)}</dl>
        </section>
        <section>
          <h3>What this model assumes</h3>
          <ul>{ASSUMPTIONS.map((text) => <li key={text}>{text}</li>)}</ul>
          <p className="cmp-science__note">{COMPARISON_DISCLAIMER}</p>
        </section>
      </div>
    </dialog>
  );
}
