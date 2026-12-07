import { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './base.css';
import './components/beneath/beneath.css';
import { UndergroundView } from './components/UndergroundView';
import type { RainLevel } from './rain';
import { applyDocumentTheme } from './theme';

const StreetComparison = lazy(() => import('./components/compare/StreetComparison').then((module) => ({ default: module.StreetComparison })));

function App() {
  const [hash, setHash] = useState(() => location.hash);
  const [level, setLevel] = useState<RainLevel>(1);
  useEffect(() => {
    const navigate = () => setHash(location.hash);
    addEventListener('hashchange', navigate);
    return () => removeEventListener('hashchange', navigate);
  }, []);

  if (hash === '#compare-3d' || hash === '#compare-2d') {
    return (
      <Suspense fallback={<p role="status">Loading street comparison…</p>}>
        <StreetComparison threeDimensional={hash === '#compare-3d'} level={level} onLevel={setLevel} />
      </Suspense>
    );
  }
  return <UndergroundView />;
}

applyDocumentTheme();

createRoot(document.getElementById('root')!).render(<App />);
