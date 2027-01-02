// What the Home screen collects, and how it becomes a search query.

export type Mode = 'healthy' | 'cuisine' | 'quick' | 'fridge';

export const CUISINES = [
  'Indian',
  'Thai',
  'Mexican',
  'Italian',
  'Chinese',
  'Japanese',
  'Korean',
  'Mediterranean',
  'Middle Eastern',
  'Greek',
  'French',
  'American',
] as const;

export type SearchState = {
  q: string;
  modes: Mode[];
  minProtein: number;
  maxCalories: number;
  cuisines: string[];
  maxTime: number;
  ingredients: string[];
};

export const DEFAULT_STATE: SearchState = {
  q: '',
  modes: [],
  minProtein: 25,
  maxCalories: 600,
  cuisines: [],
  maxTime: 30,
  ingredients: [],
};

const STORAGE_KEY = 'dd:home-state';

/** Remembers your last choices on this phone (a convenience only). */
export function loadState(): SearchState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...DEFAULT_STATE, ...(JSON.parse(raw) as Partial<SearchState>) };
  } catch {
    // Ignore unreadable storage.
  }
  return DEFAULT_STATE;
}

export function saveState(state: SearchState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore.
  }
}

/** Only the active modes' settings go into the query. */
export function toQuery(s: SearchState): string {
  const p = new URLSearchParams();
  if (s.q.trim()) p.set('q', s.q.trim());
  if (s.modes.includes('healthy')) {
    p.set('minProtein', String(s.minProtein));
    p.set('maxCalories', String(s.maxCalories));
  }
  if (s.modes.includes('cuisine') && s.cuisines.length) p.set('cuisines', s.cuisines.map((c) => c.toLowerCase()).join(','));
  if (s.modes.includes('quick')) p.set('maxTime', String(s.maxTime));
  if (s.modes.includes('fridge') && s.ingredients.length) p.set('ingredients', s.ingredients.join(','));
  return p.toString();
}

export type FilterChip = { key: string; label: string };

/** Human labels for each filter in a query, for the removable chips on Results. */
export function chipsFor(query: string): FilterChip[] {
  const p = new URLSearchParams(query);
  const chips: FilterChip[] = [];
  const q = p.get('q');
  if (q) chips.push({ key: 'q', label: `“${q}”` });
  const protein = p.get('minProtein');
  if (protein) chips.push({ key: 'minProtein', label: `Protein ≥ ${protein} g` });
  const kcal = p.get('maxCalories');
  if (kcal) chips.push({ key: 'maxCalories', label: `≤ ${kcal} kcal` });
  const cuisines = p.get('cuisines');
  if (cuisines) {
    chips.push({
      key: 'cuisines',
      label: cuisines
        .split(',')
        .map((c) => c.replace(/\b\w/g, (m) => m.toUpperCase()))
        .join(', '),
    });
  }
  const time = p.get('maxTime');
  if (time) chips.push({ key: 'maxTime', label: `Under ${time} min` });
  const ing = p.get('ingredients');
  if (ing) chips.push({ key: 'ingredients', label: `Uses ${ing.split(',').join(', ')}` });
  return chips;
}

export function withoutFilter(query: string, key: string): string {
  const p = new URLSearchParams(query);
  p.delete(key);
  return p.toString();
}

export function summary(s: SearchState): string {
  const names: Record<Mode, string> = { healthy: 'Healthy', cuisine: 'Cuisine', quick: 'Quick', fridge: 'Fridge' };
  const active = s.modes.map((m) => names[m]);
  if (s.q.trim()) active.unshift(`“${s.q.trim()}”`);
  return active.length ? active.join(' + ') : '';
}
