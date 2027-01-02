import type { Ingredient, Quota, RecipeCard, RecipeDetail } from '../shared/types';
import type { SearchParams } from './params';
import { nonVegTerm } from './veg';

const BASE = 'https://api.spoonacular.com';
const RESULTS_PER_SEARCH = 10;
// Spoonacular's "main course" tag is too sparse to filter on (vegetarian Thai
// has none), so search everything and drop only what's clearly not dinner.
const NOT_DINNER = new Set(['dessert', 'beverage', 'drink', 'sauce', 'condiment', 'dip', 'spread']);

export class SpoonacularError extends Error {
  constructor(
    message: string,
    readonly kind: 'quota' | 'auth' | 'not_found' | 'upstream',
    readonly quota: Quota | null,
  ) {
    super(message);
  }
}

type Fetch = typeof fetch;

// ---- Raw response shapes (only the fields we read) ----

type Nutrient = { name?: string; amount?: number; unit?: string };
type RawSearchResult = {
  id: number;
  title?: string;
  image?: string;
  readyInMinutes?: number;
  cuisines?: string[];
  sourceName?: string;
  sourceUrl?: string;
  vegetarian?: boolean;
  dishTypes?: string[];
  nutrition?: { nutrients?: Nutrient[]; ingredients?: { name?: string }[] };
  usedIngredients?: { name?: string }[];
  missedIngredients?: { name?: string }[];
};
type RawSearch = { results?: RawSearchResult[] };
type RawInfo = RawSearchResult & {
  servings?: number;
  creditsText?: string;
  extendedIngredients?: { name?: string; original?: string; amount?: number; unit?: string }[];
  analyzedInstructions?: { steps?: { step?: string }[] }[];
  instructions?: string;
};

// ---- Helpers ----

function readQuota(headers: Headers): Quota | null {
  const num = (name: string) => {
    const v = headers.get(name);
    if (v === null) return null;
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
  };
  const left = num('X-API-Quota-Left');
  const used = num('X-API-Quota-Used');
  if (left === null && used === null) return null;
  return { left, used, at: new Date().toISOString() };
}

function nutrient(list: Nutrient[] | undefined, name: string): number | null {
  const n = list?.find((x) => x.name?.toLowerCase() === name.toLowerCase());
  return typeof n?.amount === 'number' ? Math.round(n.amount) : null;
}

function safeUrl(u: string | undefined): string | null {
  if (!u) return null;
  try {
    const url = new URL(u);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

const names = (list?: { name?: string }[]) => (list ?? []).map((x) => x.name ?? '').filter(Boolean);

async function call<T>(fetchFn: Fetch, path: string, query: URLSearchParams, apiKey: string) {
  // The key goes in a header, not the URL, so it never lands in logs.
  const res = await fetchFn(`${BASE}${path}?${query}`, {
    headers: { 'x-api-key': apiKey, Accept: 'application/json' },
  });
  const quota = readQuota(res.headers);
  if (res.status === 402) throw new SpoonacularError('Daily Spoonacular quota used up', 'quota', quota);
  if (res.status === 401 || res.status === 403) throw new SpoonacularError('Spoonacular rejected the API key', 'auth', quota);
  if (res.status === 404) throw new SpoonacularError('Recipe not found', 'not_found', quota);
  if (!res.ok) throw new SpoonacularError(`Spoonacular returned ${res.status}`, 'upstream', quota);
  return { data: (await res.json()) as T, quota };
}

// ---- Search ----

export function searchQuery(params: SearchParams): URLSearchParams {
  const q = new URLSearchParams({
    diet: 'vegetarian',
    instructionsRequired: 'true',
    addRecipeInformation: 'true',
    addRecipeNutrition: 'true',
    number: String(RESULTS_PER_SEARCH),
  });
  if (params.q) q.set('query', params.q);
  if (params.cuisines?.length) q.set('cuisine', params.cuisines.join(','));
  if (params.maxTime !== undefined) q.set('maxReadyTime', String(params.maxTime));
  if (params.minProtein !== undefined) q.set('minProtein', String(params.minProtein));
  if (params.maxCalories !== undefined) q.set('maxCalories', String(params.maxCalories));
  if (params.ingredients?.length) {
    q.set('includeIngredients', params.ingredients.join(','));
    q.set('fillIngredients', 'true');
    q.set('ignorePantry', 'true');
    q.set('sort', 'max-used-ingredients');
  } else if (params.maxTime !== undefined) {
    q.set('sort', 'time');
    q.set('sortDirection', 'asc');
  }
  return q;
}

export async function searchRecipes(
  params: SearchParams,
  apiKey: string,
  fetchFn: Fetch = fetch,
): Promise<{ results: RecipeCard[]; quota: Quota | null }> {
  const { data, quota } = await call<RawSearch>(fetchFn, '/recipes/complexSearch', searchQuery(params), apiKey);
  const results: RecipeCard[] = [];
  for (const r of data.results ?? []) {
    if (r.vegetarian === false) continue;
    if (r.dishTypes?.some((t) => NOT_DINNER.has(t))) continue;
    const texts = [r.title ?? '', ...names(r.nutrition?.ingredients), ...names(r.usedIngredients), ...names(r.missedIngredients)];
    if (nonVegTerm(texts.join('\n'))) continue;
    results.push({
      id: r.id,
      title: r.title ?? 'Untitled recipe',
      image: safeUrl(r.image),
      minutes: r.readyInMinutes ?? null,
      protein: nutrient(r.nutrition?.nutrients, 'Protein'),
      calories: nutrient(r.nutrition?.nutrients, 'Calories'),
      cuisines: r.cuisines ?? [],
      sourceName: r.sourceName ?? null,
      sourceUrl: safeUrl(r.sourceUrl),
      ...(params.ingredients?.length
        ? { usedIngredients: names(r.usedIngredients), missedIngredients: names(r.missedIngredients) }
        : {}),
    });
  }
  return { results, quota };
}

// ---- Recipe detail ----

export async function getRecipe(
  id: number,
  apiKey: string,
  fetchFn: Fetch = fetch,
): Promise<{ recipe: Omit<RecipeDetail, 'quota'>; quota: Quota | null }> {
  const { data: r, quota } = await call<RawInfo>(
    fetchFn,
    `/recipes/${id}/information`,
    new URLSearchParams({ includeNutrition: 'true' }),
    apiKey,
  );
  const ingredients: Ingredient[] = (r.extendedIngredients ?? []).map((i) => ({
    name: i.name ?? '',
    amount: typeof i.amount === 'number' ? i.amount : null,
    unit: i.unit ?? '',
    original: i.original ?? i.name ?? '',
  }));
  let steps = (r.analyzedInstructions ?? []).flatMap((s) => (s.steps ?? []).map((x) => x.step?.trim() ?? '')).filter(Boolean);
  if (steps.length === 0 && r.instructions) {
    // Plain-text fallback; strip any HTML tags Spoonacular includes.
    steps = r.instructions
      .replace(/<[^>]*>/g, '\n')
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  const nonVeg = r.vegetarian === false ? 'not marked vegetarian' : nonVegTerm([r.title ?? '', ...ingredients.map((i) => i.original)].join('\n'));
  return {
    recipe: {
      id: r.id,
      title: r.title ?? 'Untitled recipe',
      image: safeUrl(r.image),
      servings: r.servings ?? null,
      minutes: r.readyInMinutes ?? null,
      protein: nutrient(r.nutrition?.nutrients, 'Protein'),
      calories: nutrient(r.nutrition?.nutrients, 'Calories'),
      cuisines: r.cuisines ?? [],
      ingredients,
      steps,
      sourceName: r.sourceName ?? null,
      sourceUrl: safeUrl(r.sourceUrl),
      credits: r.creditsText ?? null,
      nonVegTerm: nonVeg ?? null,
    },
    quota,
  };
}
