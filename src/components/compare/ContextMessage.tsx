import type { Part } from './content';
import { FOLLOW, type StreetKind } from './waterModel';

/** One short message per street: the part being explored, the followed drop, or what is happening now. */
export function ContextMessage({ kind, text, part, step }: { kind: StreetKind; text: string; part: Part | undefined; step: number }) {
  const following = step >= 0;
  return (
    <div className={`cmp-message cmp-message--${kind}`} aria-live="polite">
      <p key={following ? step : part ? part.id : text}>
        {following ? <><b>{step + 1}/{FOLLOW.length}</b> {FOLLOW[step][kind]}</> : part ? <><b>{part.name}.</b> {part.text}</> : text}
      </p>
    </div>
  );
}
