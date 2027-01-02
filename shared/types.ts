// Types shared by the Worker API and the app.

export type Quota = {
  /** Points left today, from Spoonacular's X-API-Quota-Left header. */
  left: number | null;
  used: number | null;
  /** ISO time the numbers were read. */
  at: string;
};

export type RecipeCard = {
  id: number;
  title: string;
  image: string | null;
  minutes: number | null;
  protein: number | null;
  calories: number | null;
  cuisines: string[];
  sourceName: string | null;
  sourceUrl: string | null;
  /** Fridge mode only. */
  usedIngredients?: string[];
  missedIngredients?: string[];
};

export type SearchResponse = {
  results: RecipeCard[];
  totalResults: number;
  /** Results removed by the extra vegetarian check. */
  hidden: number;
  cached: boolean;
  quota: Quota | null;
};

export type Ingredient = { name: string; amount: number | null; unit: string; original: string };

export type RecipeDetail = {
  id: number;
  title: string;
  image: string | null;
  servings: number | null;
  minutes: number | null;
  protein: number | null;
  calories: number | null;
  cuisines: string[];
  ingredients: Ingredient[];
  steps: string[];
  sourceName: string | null;
  sourceUrl: string | null;
  credits: string | null;
  /** Set when the extra vegetarian check found something. */
  nonVegTerm: string | null;
  cached: boolean;
  quota: Quota | null;
};

export type ApiErrorBody = {
  error: string;
  code?: 'quota' | 'not_configured' | 'upstream' | 'bad_request' | 'not_found';
  quota?: Quota | null;
  /** When the daily search allowance resets (midnight UTC), for quota errors. */
  resetsAt?: string;
};
