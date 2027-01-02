import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Quota } from '../../shared/types';
import { BookIcon, ClockIcon, FridgeIcon, GlobeIcon, LeafIcon, SearchIcon, XIcon } from '../icons';
import { Logo } from '../Logo';
import { href } from '../router';
import { CUISINES, MAX_INGREDIENTS, isValidIngredient, titleCase, type Cuisine } from '../../shared/search';
import { loadState, saveState, summary, toQuery, type Mode, type SearchState } from '../search';

const PROTEIN_OPTIONS = [15, 20, 25, 30, 35];
const CALORIE_OPTIONS = [400, 500, 600, 700, 800];
const TIME_OPTIONS = [15, 30, 45, 60];

type Props = { quota: Quota | null; children?: ReactNode };

export function Home({ quota, children }: Props) {
  const [s, setS] = useState<SearchState>(loadState);
  const [ingredientDraft, setIngredientDraft] = useState('');

  useEffect(() => saveState(s), [s]);

  const update = (patch: Partial<SearchState>) => setS((prev) => ({ ...prev, ...patch }));
  const toggleMode = (m: Mode) =>
    update({ modes: s.modes.includes(m) ? s.modes.filter((x) => x !== m) : [...s.modes, m] });
  const toggleCuisine = (c: Cuisine) =>
    update({ cuisines: s.cuisines.includes(c) ? s.cuisines.filter((x) => x !== c) : [...s.cuisines, c] });

  const addIngredient = (e?: FormEvent) => {
    e?.preventDefault();
    const items = ingredientDraft
      .split(',')
      .map((i) => i.trim().toLowerCase())
      .filter(isValidIngredient);
    if (items.length) update({ ingredients: [...new Set([...s.ingredients, ...items])].slice(0, MAX_INGREDIENTS) });
    setIngredientDraft('');
  };

  const query = toQuery(s);
  const label = summary(s);

  const find = (e: FormEvent) => {
    e.preventDefault();
    if (query) window.location.hash = href.results(query);
  };

  return (
    <main className="screen">
      <header className="top">
        <span className="brand">
          <Logo size={30} />
          <span>
            Dinner <span className="brand-accent">Dial</span>
          </span>
        </span>
        <QuotaPill quota={quota} />
      </header>

      <h1>What kind of dinner tonight?</h1>

      <form className="stack" onSubmit={find}>
        <label className="search">
          <SearchIcon />
          <span className="visually-hidden">Search a dish or ingredient</span>
          <input
            type="search"
            value={s.q}
            onChange={(e) => update({ q: e.target.value.slice(0, 80) })}
            placeholder="Search a dish or ingredient"
            enterKeyHint="search"
          />
        </label>

        <div className="modes" role="group" aria-label="Kind of dinner">
          <ModeTile icon={<LeafIcon />} name="Healthy" hint={`Protein ≥ ${s.minProtein} g · ≤ ${s.maxCalories} kcal`} on={s.modes.includes('healthy')} onClick={() => toggleMode('healthy')} />
          <ModeTile icon={<GlobeIcon />} name="Cuisine" hint={s.cuisines.length ? s.cuisines.map(titleCase).join(', ') : 'Indian, Thai, Mexican…'} on={s.modes.includes('cuisine')} onClick={() => toggleMode('cuisine')} />
          <ModeTile icon={<ClockIcon />} name="Quick" hint={`Under ${s.maxTime} min`} on={s.modes.includes('quick')} onClick={() => toggleMode('quick')} />
          <ModeTile icon={<FridgeIcon />} name="Use my fridge" hint={s.ingredients.length ? s.ingredients.join(', ') : 'What you have on hand'} on={s.modes.includes('fridge')} onClick={() => toggleMode('fridge')} />
        </div>

        {s.modes.includes('healthy') && (
          <fieldset className="panel">
            <legend>Healthy</legend>
            <ChipRow label="Protein at least" options={PROTEIN_OPTIONS} value={s.minProtein} unit=" g" onPick={(v) => update({ minProtein: v })} />
            <ChipRow label="Calories at most" options={CALORIE_OPTIONS} value={s.maxCalories} unit=" kcal" onPick={(v) => update({ maxCalories: v })} />
          </fieldset>
        )}

        {s.modes.includes('cuisine') && (
          <fieldset className="panel">
            <legend>Cuisine (pick any)</legend>
            <div className="chips">
              {CUISINES.map((c) => (
                <button type="button" key={c} className="chip" aria-pressed={s.cuisines.includes(c)} onClick={() => toggleCuisine(c)}>
                  {titleCase(c)}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {s.modes.includes('quick') && (
          <fieldset className="panel">
            <legend>Quick</legend>
            <ChipRow label="Ready in under" options={TIME_OPTIONS} value={s.maxTime} unit=" min" onPick={(v) => update({ maxTime: v })} />
          </fieldset>
        )}

        {s.modes.includes('fridge') && (
          <fieldset className="panel">
            <legend>Use my fridge</legend>
            <div className="add-row">
              <label className="visually-hidden" htmlFor="ingredient">
                Add an ingredient
              </label>
              <input
                id="ingredient"
                className="text-input"
                value={ingredientDraft}
                onChange={(e) => setIngredientDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addIngredient(e);
                }}
                placeholder="e.g. tofu, spinach"
                enterKeyHint="done"
              />
              <button type="button" className="btn-secondary" onClick={() => addIngredient()}>
                Add
              </button>
            </div>
            {s.ingredients.length > 0 && (
              <div className="chips">
                {s.ingredients.map((i) => (
                  <button
                    type="button"
                    key={i}
                    className="chip"
                    aria-pressed="true"
                    aria-label={`Remove ${i}`}
                    onClick={() => update({ ingredients: s.ingredients.filter((x) => x !== i) })}
                  >
                    {i} <XIcon />
                  </button>
                ))}
              </div>
            )}
          </fieldset>
        )}

        <div className="tile-row" aria-disabled="true">
          <BookIcon />
          <span className="tile-text">
            <span className="mode-name">My recipes</span>
            <span className="mode-hint">Your saved recipes arrive in Phase 2</span>
          </span>
        </div>

        <div className="find">
          <button type="submit" className="btn-primary" disabled={!query} aria-describedby="find-hint">
            Dial it in
          </button>
          <p id="find-hint" className="find-hint">
            {query ? label : 'Pick a mode or search'}
          </p>
        </div>
      </form>

      {children}
    </main>
  );
}

function ModeTile(props: { icon: ReactNode; name: string; hint: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" className="mode" aria-pressed={props.on} onClick={props.onClick}>
      {props.icon}
      <span className="mode-name">{props.name}</span>
      <span className="mode-hint">{props.hint}</span>
    </button>
  );
}

function ChipRow(props: { label: string; options: number[]; value: number; unit: string; onPick: (v: number) => void }) {
  return (
    <div className="chip-row">
      <span className="chip-row-label">{props.label}</span>
      <div className="chips">
        {props.options.map((o) => (
          <button type="button" key={o} className="chip" aria-pressed={props.value === o} onClick={() => props.onPick(o)}>
            {o}
            {props.unit}
          </button>
        ))}
      </div>
    </div>
  );
}

function QuotaPill({ quota }: { quota: Quota | null }) {
  if (!quota || quota.left === null) return null;
  const left = Math.max(0, Math.floor(quota.left));
  return (
    <span className={`status${left < 5 ? ' status-low' : ''}`} role="status">
      {left} search points left today
    </span>
  );
}
