import { useEffect, useState } from 'react';
import { api, type Health, type Me } from './api';
import { Logo } from './Logo';

// Phase 0 shell: proves the app installs, the Worker answers and sign-in works.
// The real screens are built in Phase 1 from the approved mockups.

const MODES = [
  { name: 'Healthy', hint: 'Protein and calorie goals' },
  { name: 'Cuisine', hint: 'Indian, Thai, Mexican…' },
  { name: 'Quick', hint: 'Under 30 min' },
  { name: 'Use my fridge', hint: 'What you have on hand' },
];

export default function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.me(), api.health()])
      .then(([m, h]) => {
        setMe(m);
        setHealth(h);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  return (
    <main className="app">
      <header className="top">
        <span className="brand">
          <Logo size={30} />
          <span>
            Dinner <span className="brand-accent">Dial</span>
          </span>
        </span>
        <span className="status" role="status">
          {error ? 'Offline or signed out' : me ? me.email : 'Connecting…'}
        </span>
      </header>

      <h1>What kind of dinner tonight?</h1>

      <div className="modes">
        {MODES.map((m) => (
          <button key={m.name} className="mode" disabled>
            <span className="mode-name">{m.name}</span>
            <span className="mode-hint">{m.hint}</span>
          </button>
        ))}
      </div>
      <p className="note">Search arrives in Phase 1.</p>

      <section className="checks" aria-label="Setup checks">
        <h2>Setup checks</h2>
        <ul>
          <li>API: {error ? `not reachable (${error})` : health ? 'reachable' : 'checking…'}</li>
          <li>Database: {health ? health.db : '…'}</li>
          <li>Signed in as: {me ? me.email : '…'}</li>
        </ul>
      </section>
    </main>
  );
}
