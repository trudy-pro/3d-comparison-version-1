const Icon = ({ d, fill }: { d: string; fill?: boolean }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path d={d} fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export function PlaybackControls({ paused, still, following, onPause, onRestart, onFollow, onNext, onEndFollow }: {
  paused: boolean;
  /** reduced motion: there is nothing to play */
  still: boolean;
  following: boolean;
  onPause: () => void;
  onRestart: () => void;
  onFollow: () => void;
  onNext: () => void;
  onEndFollow: () => void;
}) {
  return (
    <div className="cmp-play" role="group" aria-label="Playback">
      {!still && (
        <button type="button" className="cmp-play__main" onClick={onPause}>
          <Icon fill={paused} d={paused ? 'M8 5.5l10.5 6.5L8 18.5z' : 'M9 6v12M15 6v12'} /> {paused ? 'Play' : 'Pause'}
        </button>
      )}
      <button type="button" onClick={onRestart}><Icon d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" /> Restart</button>
      {following ? (
        <>
          <button type="button" onClick={onNext}>Next <Icon d="M10 6l6 6-6 6" /></button>
          <button type="button" onClick={onEndFollow}>Stop following</button>
        </>
      ) : (
        <button type="button" onClick={onFollow}><Icon d="M12 3.5c3.6 4.4 6 7.6 6 10.6a6 6 0 0 1-12 0c0-3 2.4-6.2 6-10.6Z" /> Follow one drop</button>
      )}
    </div>
  );
}
