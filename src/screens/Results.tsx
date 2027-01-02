import { useEffect, useState } from 'react';
import type { Quota, SearchResponse } from '../../shared/types';
import { ApiError, api } from '../api';
import { BackIcon, XIcon } from '../icons';
import { goBack, href } from '../router';
import { chipsFor, withoutFilter } from '../search';

type Props = { query: string; onQuota: (q: Quota | null) => void };

type State =
  | { kind: 'loading' }
  | { kind: 'ok'; data: SearchResponse }
  | { kind: 'error'; message: string; resetsAt?: string };

export function Results({ query, onQuota }: Props) {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    const ctrl = new AbortController();
    setState({ kind: 'loading' });
    api
      .search(query, ctrl.signal)
      .then((data) => {
        setState({ kind: 'ok', data });
        if (data.quota) onQuota(data.quota);
      })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        if (e instanceof ApiError) {
          if (e.body.quota) onQuota(e.body.quota);
          setState({ kind: 'error', message: e.message, resetsAt: e.body.resetsAt });
        } else {
          setState({ kind: 'error', message: 'Could not reach Dinner Dial. Check your connection.' });
        }
      });
    return () => ctrl.abort();
  }, [query, onQuota]);

  const chips = chipsFor(query);
  const title =
    state.kind === 'ok' ? `${state.data.results.length} dinner${state.data.results.length === 1 ? '' : 's'}` : 'Dinners';

  return (
    <main className="screen">
      <header className="bar">
        <button type="button" className="icon-btn" onClick={goBack} aria-label="Back">
          <BackIcon />
        </button>
        <h1 className="bar-title">{title}</h1>
      </header>

      {chips.length > 0 && (
        <div className="chips" aria-label="Filters">
          {chips.map((c) => {
            const next = withoutFilter(query, c.key);
            return (
              <a
                key={c.key}
                className="chip"
                aria-pressed="true"
                href={next ? href.results(next) : href.home()}
                aria-label={`Remove filter ${c.label}`}
              >
                {c.label} <XIcon />
              </a>
            );
          })}
        </div>
      )}

      {state.kind === 'loading' && (
        <p className="note" role="status">
          Finding dinners…
        </p>
      )}

      {state.kind === 'error' && (
        <div className="notice" role="alert">
          <p>{state.message}</p>
          {state.resetsAt && (
            <p className="note">
              It resets at{' '}
              {new Date(state.resetsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Searches you
              ran in the last hour still work.
            </p>
          )}
        </div>
      )}

      {state.kind === 'ok' && (
        <>
          {state.data.hidden > 0 && (
            <p className="note">
              {state.data.hidden} hidden by the vegetarian check{state.data.cached ? ' · from the last hour' : ''}
            </p>
          )}
          {state.data.results.length === 0 ? (
            <div className="notice">
              <p>No vegetarian dinners matched. Try removing a filter.</p>
            </div>
          ) : (
            <ul className="cards">
              {state.data.results.map((r) => (
                <li key={r.id}>
                  <a className="card" href={href.recipe(r.id)}>
                    {r.image ? (
                      <img className="card-img" src={r.image} alt="" loading="lazy" width={92} height={92} />
                    ) : (
                      <span className="card-img card-img-empty" aria-hidden="true" />
                    )}
                    <span className="card-body">
                      {r.sourceName && <span className="card-source">{r.sourceName}</span>}
                      <span className="card-title">{r.title}</span>
                      <span className="card-meta">
                        {[
                          r.minutes !== null && `${r.minutes} min`,
                          r.protein !== null && `${r.protein} g protein`,
                          r.calories !== null && `${r.calories} kcal`,
                          r.cuisines[0],
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                      {r.usedIngredients && (
                        <span className="card-meta">
                          Uses {r.usedIngredients.join(', ') || 'none'}
                          {r.missedIngredients?.length ? ` · also needs ${r.missedIngredients.length}` : ''}
                        </span>
                      )}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
          <p className="credit">
            Recipe data from{' '}
            <a href="https://spoonacular.com/food-api" target="_blank" rel="noopener noreferrer">
              spoonacular
            </a>
          </p>
        </>
      )}
    </main>
  );
}
