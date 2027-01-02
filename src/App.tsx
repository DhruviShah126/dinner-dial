import { useCallback, useEffect, useState } from 'react';
import type { Quota } from '../shared/types';
import { api, ApiError, type Health, type SetupHint } from './api';
import { useRoute } from './router';
import { Home } from './screens/Home';
import { Recipe } from './screens/Recipe';
import { Results } from './screens/Results';

export default function App() {
  const route = useRoute();
  const [quota, setQuota] = useState<Quota | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [setup, setSetup] = useState<SetupHint | null>(null);

  useEffect(() => {
    Promise.all([api.me(), api.health(), api.quota()])
      .then(([, h, q]) => {
        setHealth(h);
        setQuota(q.quota);
      })
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : String(e));
        if (e instanceof ApiError && e.body.setup) setSetup(e.body.setup);
      });
  }, []);

  const onQuota = useCallback((q: Quota | null) => setQuota(q), []);

  if (route.name === 'results') return <Results query={route.query} onQuota={onQuota} />;
  if (route.name === 'recipe') return <Recipe id={route.id} onQuota={onQuota} />;

  const missingKey = health?.keys && !health.keys.spoonacular;
  const needsAttention = error || (health && health.db !== 'ok') || missingKey;

  return (
    <Home quota={quota}>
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
      {needsAttention && (
        <section className="checks" aria-label="Setup checks">
          <h2>Setup checks</h2>
          <ul>
            <li>API: {error ? `not ready (${error})` : 'reachable'}</li>
            <li>Database: {health ? health.db : '…'}</li>
            {health?.keys && <li>Spoonacular key: {health.keys.spoonacular ? 'set' : 'missing (npx wrangler secret put SPOONACULAR_API_KEY)'}</li>}
          </ul>
        </section>
      )}
    </Home>
  );
}
