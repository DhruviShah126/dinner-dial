import { useEffect, useState } from 'react';
import { api, ApiError, type Health, type Me, type SetupHint } from './api';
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
  const [setup, setSetup] = useState<SetupHint | null>(null);

  useEffect(() => {
    Promise.all([api.me(), api.health()])
      .then(([m, h]) => {
        setMe(m);
        setHealth(h);
      })
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : String(e));
        if (e instanceof ApiError && e.setup) setSetup(e.setup);
      });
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
          {error ? 'Setup needed' : me ? me.email : 'Connecting…'}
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

      {setup && (
        <section className="checks" aria-label="Finish sign-in setup">
          <h2>One step left: store these two values</h2>
          <p className="setup-text">
            Sign-in works, but the app needs your Access identifiers. In your dinner-dial folder, run each command and
            paste the value when asked:
          </p>
          <pre className="setup-cmd">npx wrangler secret put ACCESS_TEAM_DOMAIN</pre>
          <p className="setup-value">
            Value: <code>{setup.ACCESS_TEAM_DOMAIN}</code>
          </p>
          <pre className="setup-cmd">npx wrangler secret put ACCESS_AUD</pre>
          <p className="setup-value">
            Value: <code>{setup.ACCESS_AUD}</code>
          </p>
          <p className="setup-text">Then reload this page.</p>
        </section>
      )}

      {/* Shown only when something needs attention; hidden once everything works. */}
      {(error || (health && health.db !== 'ok')) && (
        <section className="checks" aria-label="Setup checks">
          <h2>Setup checks</h2>
          <ul>
            <li>API: {error ? `not ready (${error})` : 'reachable'}</li>
            <li>Database: {health ? health.db : '…'}</li>
            <li>Signed in as: {me ? `${me.email} (via ${me.via})` : '…'}</li>
          </ul>
        </section>
      )}
    </main>
  );
}
