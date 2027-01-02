/**
 * Search input from the app, checked and normalised before anything reaches
 * Spoonacular. Unknown keys are dropped, numbers are clamped, text is limited,
 * and the normalised form doubles as the cache key so equivalent searches
 * ("Thai, 30 min" and "30 min, thai") share one cached answer.
 */

export const CUISINES = [
  'indian',
  'thai',
  'mexican',
  'italian',
  'chinese',
  'japanese',
  'korean',
  'mediterranean',
  'middle eastern',
  'greek',
  'french',
  'american',
] as const;

export type Cuisine = (typeof CUISINES)[number];

export type SearchParams = {
  q?: string;
  cuisines?: Cuisine[];
  maxTime?: number;
  minProtein?: number;
  maxCalories?: number;
  ingredients?: string[];
};

export type ParseResult = { ok: true; params: SearchParams } | { ok: false; error: string };

const MAX_QUERY = 80;
const MAX_INGREDIENTS = 10;
const MAX_INGREDIENT_LEN = 40;
// Letters (any language), spaces, hyphens and apostrophes only.
const WORDS = /^[\p{L}][\p{L} '\-]*$/u;

function intInRange(raw: string | null, min: number, max: number): number | undefined | null {
  if (raw === null || raw === '') return undefined;
  if (!/^\d{1,4}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= min && n <= max ? n : null;
}

export function parseSearchParams(url: URL): ParseResult {
  const sp = url.searchParams;
  const params: SearchParams = {};

  const q = sp.get('q')?.trim().replace(/\s+/g, ' ');
  if (q) {
    if (q.length > MAX_QUERY) return { ok: false, error: 'Search text is too long' };
    params.q = q.toLowerCase();
  }

  const cuisineRaw = sp.get('cuisines');
  if (cuisineRaw) {
    const list = [...new Set(cuisineRaw.toLowerCase().split(',').map((c) => c.trim()).filter(Boolean))];
    if (list.some((c) => !(CUISINES as readonly string[]).includes(c))) return { ok: false, error: 'Unknown cuisine' };
    params.cuisines = (list as Cuisine[]).sort();
  }

  const maxTime = intInRange(sp.get('maxTime'), 5, 240);
  if (maxTime === null) return { ok: false, error: 'maxTime must be 5–240 minutes' };
  if (maxTime !== undefined) params.maxTime = maxTime;

  const minProtein = intInRange(sp.get('minProtein'), 0, 150);
  if (minProtein === null) return { ok: false, error: 'minProtein must be 0–150 g' };
  if (minProtein !== undefined) params.minProtein = minProtein;

  const maxCalories = intInRange(sp.get('maxCalories'), 50, 3000);
  if (maxCalories === null) return { ok: false, error: 'maxCalories must be 50–3000' };
  if (maxCalories !== undefined) params.maxCalories = maxCalories;

  const ingRaw = sp.get('ingredients');
  if (ingRaw) {
    const list = [
      ...new Set(
        ingRaw
          .toLowerCase()
          .split(',')
          .map((i) => i.trim().replace(/\s+/g, ' '))
          .filter(Boolean),
      ),
    ];
    if (list.length > MAX_INGREDIENTS) return { ok: false, error: `At most ${MAX_INGREDIENTS} ingredients` };
    if (list.some((i) => i.length > MAX_INGREDIENT_LEN || !WORDS.test(i))) {
      return { ok: false, error: 'Ingredients may only contain letters, spaces and hyphens' };
    }
    params.ingredients = list.sort();
  }

  if (Object.keys(params).length === 0) return { ok: false, error: 'Choose at least one filter or type a search' };
  return { ok: true, params };
}

/** Stable text form of the params, used as the cache key. */
export function cacheKeyFor(params: SearchParams): string {
  const parts: string[] = [];
  if (params.q) parts.push(`q=${params.q}`);
  if (params.cuisines?.length) parts.push(`c=${params.cuisines.join('|')}`);
  if (params.maxTime !== undefined) parts.push(`t=${params.maxTime}`);
  if (params.minProtein !== undefined) parts.push(`p=${params.minProtein}`);
  if (params.maxCalories !== undefined) parts.push(`k=${params.maxCalories}`);
  if (params.ingredients?.length) parts.push(`i=${params.ingredients.join('|')}`);
  return `spoon:search:v1:${parts.join('&')}`;
}
