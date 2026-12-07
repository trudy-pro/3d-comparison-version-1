import type { RainLevel } from '../../rain';
import { ROWS } from './content';
import type { Stage, StreetKind } from './waterModel';

const LEVEL_NAME = ['light', 'steady', 'heavy'];

/** Qualitative comparison. It follows the rain setting, and changes once the rain has stopped. */
export function ComparisonSummary({ level, stage }: { level: RainLevel; stage: Stage }) {
  const after = stage > 0;
  const cell = (row: (typeof ROWS)[number], kind: StreetKind) => {
    const [strength, text] = after ? row.later[kind] : row.rain[kind][level];
    return (
      <td className={`cmp-cell cmp-cell--${kind}`}>
        <span className="cmp-pips" aria-hidden="true">{[1, 2, 3].map((n) => <i key={n} className={n <= strength ? 'on' : ''} />)}</span>
        {text}
      </td>
    );
  };
  return (
    <section className="cmp-summary" aria-labelledby="cmp-summary-title">
      <h3 id="cmp-summary-title">{after ? 'After the rain stops' : `During ${LEVEL_NAME[level]} rain`}</h3>
      <table>
        <thead>
          <tr><th scope="col">Process</th><th scope="col">Conventional street</th><th scope="col">Sponge-city street</th></tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.name}><th scope="row">{row.name}</th>{cell(row, 'before')}{cell(row, 'after')}</tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
