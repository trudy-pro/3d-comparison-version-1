import type { Stage } from './waterModel';

/** Small pictures for the three stages. They move only while their stage is showing. */
export function StageIllustration({ stage }: { stage: Stage }) {
  return (
    <svg viewBox="0 -5 96 66" className="cmp-art" aria-hidden="true">
      {stage === 0 && (
        <>
          <path className="soil" d="M8 45 H88 V56 Q88 59 85 59 H11 Q8 59 8 56 Z" />
          <path className="cloud" d="M33 25 a10 10 0 0 1 1.5 -19.8 A14 14 0 0 1 61 9 A8.5 8.5 0 0 1 63 25 Z" />
          <path className="water fall" d="M37 30 l-2.5 9 M48 30 l-2.5 9 M59 30 l-2.5 9" />
          <path className="water run" d="M14 45 H50 Q56 45 56 50 V57" />
        </>
      )}
      {stage === 1 && (
        <>
          <path className="soil" d="M8 17 H88 V56 Q88 59 85 59 H11 Q8 59 8 56 Z" />
          <path className="basin" d="M25 26 H71 V47 Q71 53 65 53 H31 Q25 53 25 47 Z" />
          <path className="pool" d="M25 37 q5.75 -4 11.5 0 t11.5 0 t11.5 0 t11.5 0 V47 Q71 53 65 53 H31 Q25 53 25 47 Z" />
          <path className="water fall" d="M39 6 V31 M57 6 V31" />
        </>
      )}
      {stage === 2 && (
        <>
          <path className="soil" d="M8 37 H88 V56 Q88 59 85 59 H11 Q8 59 8 56 Z" />
          <path className="air" d="M32 13 q-3 -3 0 -6 t0 -6 M64 13 q-3 -3 0 -6 t0 -6" />
          <path className="leaf" d="M38 29 a9.5 9.5 0 0 1 0 -18 a11 11 0 0 1 20 0 a9.5 9.5 0 0 1 0 18 Z" />
          <path className="wood" d="M48 18 V39 M48 39 Q46 47 30 49 M48 39 Q48 48 45 56 M48 39 Q50 47 66 49 M39 47 L35 54 M57 47 L61 54" />
          <path className="sap" d="M30 49 Q46 47 48 39 V18 M66 49 Q50 47 48 39" />
        </>
      )}
    </svg>
  );
}
