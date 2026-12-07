import type { RainLevel } from '../../rain';
import { WEATHER } from './content';

const DROPS = ['M18 30 l-1.5 4 M30 30 l-1.5 4', 'M15 29 l-2.5 7 M24 29 l-2.5 7 M33 29 l-2.5 7', 'M11 28 l-4 11 M18.5 28 l-4 11 M26 28 l-4 11 M33.5 28 l-4 11 M41 28 l-4 11'];

/** Three kinds of weather instead of a number. */
export function WeatherPicker({ level, onLevel }: { level: RainLevel; onLevel: (level: RainLevel) => void }) {
  return (
    <fieldset className="cmp-weather">
      <legend className="cmp-sr">Choose the rain</legend>
      {WEATHER.map((name, i) => (
        <label key={name} className={level === i ? 'on' : ''}>
          <input type="radio" name="cmp-weather" className="cmp-sr" checked={level === i} onChange={() => onLevel(i as RainLevel)} />
          <svg viewBox="0 0 48 42" aria-hidden="true">
            <path className="cloud" d="M14 25 a8 8 0 0 1 1.2 -15.9 A11 11 0 0 1 36 12 A6.6 6.6 0 0 1 37 25 Z" />
            <path className="drops" d={DROPS[i]} />
          </svg>
          {name}
        </label>
      ))}
    </fieldset>
  );
}
