import { useEffect, useState } from 'react';
import type { Quota, RecipeDetail } from '../../shared/types';
import { ApiError, api } from '../api';
import { formatAmount, scaleAmount } from '../format';
import { BackIcon, ExternalIcon } from '../icons';
import { goBack } from '../router';

type Props = { id: number; onQuota: (q: Quota | null) => void };

type State = { kind: 'loading' } | { kind: 'ok'; data: RecipeDetail } | { kind: 'error'; message: string };

export function Recipe({ id, onQuota }: Props) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [tab, setTab] = useState<'ingredients' | 'steps'>('ingredients');
  const [servings, setServings] = useState<number | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    setState({ kind: 'loading' });
    api
      .recipe(id, ctrl.signal)
      .then((data) => {
        setState({ kind: 'ok', data });
        setServings(data.servings ?? 2);
        if (data.quota) onQuota(data.quota);
      })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        if (e instanceof ApiError && e.body.quota) onQuota(e.body.quota);
        setState({ kind: 'error', message: e instanceof Error ? e.message : 'Could not load this recipe.' });
      });
    return () => ctrl.abort();
  }, [id, onQuota]);

  if (state.kind !== 'ok') {
    return (
      <main className="screen">
        <header className="bar">
          <button type="button" className="icon-btn" onClick={goBack} aria-label="Back">
            <BackIcon />
          </button>
          <h1 className="bar-title">Recipe</h1>
        </header>
        {state.kind === 'loading' ? (
          <p className="note" role="status">
            Loading recipe…
          </p>
        ) : (
          <div className="notice" role="alert">
            <p>{state.message}</p>
          </div>
        )}
      </main>
    );
  }

  const r = state.data;
  const n = servings ?? r.servings ?? 2;

  return (
    <main className="screen screen-recipe">
      <div className="hero">
        {r.image && <img src={r.image} alt="" />}
        <button type="button" className="icon-btn hero-back" onClick={goBack} aria-label="Back">
          <BackIcon />
        </button>
      </div>

      <div className="stack">
        <div>
          {(r.sourceName || r.credits) && <p className="card-source">From {r.sourceName ?? r.credits}</p>}
          <h1 className="recipe-title">{r.title}</h1>
        </div>

        {r.nonVegTerm && (
          <div className="notice notice-warn" role="alert">
            <p>
              Heads up: this recipe mentions <strong>{r.nonVegTerm}</strong>. Check the ingredients or swap it for a
              vegetarian version.
            </p>
          </div>
        )}

        <div className="stats">
          <Stat value={r.minutes !== null ? `${r.minutes} min` : '–'} label="Total" />
          <Stat value={r.protein !== null ? `${r.protein} g` : '–'} label="Protein" highlight />
          <Stat value={r.calories !== null ? String(r.calories) : '–'} label="kcal" />
          <Stat value={r.cuisines[0] ?? '–'} label="Cuisine" />
        </div>
        <p className="note stats-note">Protein and calories are per serving.</p>

        <div className="tabs-row">
          <div className="tabs" role="tablist" aria-label="Recipe sections">
            <button type="button" role="tab" aria-selected={tab === 'ingredients'} onClick={() => setTab('ingredients')}>
              Ingredients
            </button>
            <button type="button" role="tab" aria-selected={tab === 'steps'} onClick={() => setTab('steps')}>
              Steps
            </button>
          </div>
          {tab === 'ingredients' && (
            <div className="stepper" aria-label="Servings">
              <button type="button" aria-label="Fewer servings" disabled={n <= 1} onClick={() => setServings(Math.max(1, n - 1))}>
                −
              </button>
              <span aria-live="polite">
                {n} serving{n === 1 ? '' : 's'}
              </span>
              <button type="button" aria-label="More servings" disabled={n >= 24} onClick={() => setServings(Math.min(24, n + 1))}>
                +
              </button>
            </div>
          )}
        </div>

        {tab === 'ingredients' ? (
          <ul className="ingredients" role="tabpanel">
            {r.ingredients.map((ing, i) => {
              const scaled = scaleAmount(ing.amount, r.servings, n);
              const changed = n !== r.servings && scaled !== null;
              return (
                <li key={i}>
                  {changed ? (
                    <>
                      <span>{ing.name}</span>
                      <span className="qty">
                        {formatAmount(scaled)} {ing.unit}
                      </span>
                    </>
                  ) : (
                    <span>{ing.original}</span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <ol className="steps" role="tabpanel">
            {r.steps.length ? r.steps.map((step, i) => <li key={i}>{step}</li>) : <li>No steps listed; see the original recipe.</li>}
          </ol>
        )}

        {r.sourceUrl && (
          <a className="btn-primary" href={r.sourceUrl} target="_blank" rel="noopener noreferrer">
            Open original recipe <ExternalIcon />
          </a>
        )}
        <p className="note">Saving and “Cook this” arrive in Phase 2.</p>
      </div>
    </main>
  );
}

function Stat({ value, label, highlight }: { value: string; label: string; highlight?: boolean }) {
  return (
    <div className={`stat${highlight ? ' stat-hi' : ''}`}>
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}
