import { describe, expect, it, vi } from 'vitest';
import { handleApi, type Deps } from './index';
import { MemoryCache } from './cache';
import { cacheKeyFor, parseSearchParams } from './params';
import { searchQuery } from './spoonacular';
import { nonVegTerm } from './veg';
import type { Env } from './env';

const env = (overrides: Partial<Env> = {}): Env => ({
  ASSETS: {} as Fetcher,
  DB: undefined as unknown as D1Database,
  ACCESS_TEAM_DOMAIN: '',
  ACCESS_AUD: '',
  ENVIRONMENT: 'development',
  SPOONACULAR_API_KEY: 'test-key',
  ...overrides,
});

const get = (path: string) => new Request(`https://dinner-dial.example${path}`);
// Test helper: response bodies are checked field by field below.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const body = (res: Response): Promise<any> => res.json();

function spoonResponse(body: unknown, status = 200, quota = { left: '42.5', used: '7.5' }) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'X-API-Quota-Left': quota.left, 'X-API-Quota-Used': quota.used },
  });
}

const veggie = {
  id: 1,
  title: 'Crispy tofu peanut noodles',
  image: 'https://img.spoonacular.com/recipes/1-312x231.jpg',
  readyInMinutes: 20,
  cuisines: ['Thai'],
  sourceName: 'Minimalist Baker',
  sourceUrl: 'https://minimalistbaker.com/tofu',
  vegetarian: true,
  nutrition: {
    nutrients: [
      { name: 'Calories', amount: 579.6, unit: 'kcal' },
      { name: 'Protein', amount: 29.4, unit: 'g' },
    ],
    ingredients: [{ name: 'tofu' }, { name: 'peanut butter' }],
  },
};
const sneakyFish = { ...veggie, id: 2, title: 'Pad thai', nutrition: { ...veggie.nutrition, ingredients: [{ name: 'fish sauce' }] } };
const markedMeat = { ...veggie, id: 3, title: 'Something', vegetarian: false };
const dessert = { ...veggie, id: 4, title: 'Mango sticky rice', dishTypes: ['dessert'] };

function deps(fetchImpl: (url: string, init?: RequestInit) => Promise<Response>): Deps & { fetchMock: ReturnType<typeof vi.fn> } {
  const fetchMock = vi.fn(fetchImpl);
  return { cache: new MemoryCache(), fetch: fetchMock as unknown as typeof fetch, fetchMock };
}

describe('parseSearchParams', () => {
  const parse = (qs: string) => parseSearchParams(new URL(`https://x/api/search?${qs}`));

  it('normalises equivalent searches to the same cache key', () => {
    const a = parse('cuisines=Thai,indian&maxTime=30&ingredients=Tofu, spinach');
    const b = parse('maxTime=30&cuisines=indian,thai&ingredients=spinach,tofu');
    expect(a.ok && b.ok && cacheKeyFor(a.params) === cacheKeyFor(b.params)).toBe(true);
  });

  it.each([
    ['', 'Choose at least one filter'],
    ['cuisines=martian', 'Unknown cuisine'],
    ['maxTime=2', 'maxTime'],
    ['maxTime=abc', 'maxTime'],
    ['minProtein=-5', 'minProtein'],
    ['maxCalories=99999', 'maxCalories'],
    ['ingredients=tofu;drop table', 'Ingredients may only contain'],
    [`q=${'a'.repeat(81)}`, 'too long'],
    [`ingredients=${Array.from({ length: 11 }, (_, i) => `item${'x'.repeat(i)}`).join(',')}`, 'At most 10 ingredients'],
  ])('rejects %s', (qs, message) => {
    const r = parse(qs);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(message);
  });

  it('ignores unknown keys', () => {
    const r = parse('q=curry&apiKey=steal&diet=omnivore');
    expect(r).toEqual({ ok: true, params: { q: 'curry' } });
  });
});

describe('searchQuery', () => {
  it('always asks Spoonacular for vegetarian recipes and never includes the key', () => {
    const q = searchQuery({ q: 'curry' });
    expect(q.get('diet')).toBe('vegetarian');
    expect(q.has('type')).toBe(false);
    expect([...q.keys()]).not.toContain('apiKey');
  });

  it('uses ingredient ranking in fridge mode', () => {
    const q = searchQuery({ ingredients: ['rice', 'tofu'] });
    expect(q.get('includeIngredients')).toBe('rice,tofu');
    expect(q.get('sort')).toBe('max-used-ingredients');
    expect(q.get('fillIngredients')).toBe('true');
  });
});

describe('nonVegTerm', () => {
  it.each([
    ['vegetable broth', undefined],
    ['chickpea curry', undefined],
    ['hamburger buns and graham crackers', undefined],
    ['meatless shamrock salad with agar', undefined],
    ['cauliflower steak', undefined],
    ['mince the garlic', undefined],
    ['vegan worcestershire sauce', undefined],
    ['oyster mushrooms', undefined],
    ['2 tbsp fish sauce', 'fish sauce'],
    ['chicken stock', 'chicken stock'],
    ['anchovies', 'anchovies'],
    ['bacon bits', 'bacon'],
    ['Worcestershire sauce', 'worcestershire'],
  ])('%s → %s', (text, expected) => {
    expect(nonVegTerm(text)).toBe(expected);
  });
});

describe('/api/search', () => {
  it('returns slim vegetarian cards, hides non-veg and non-dinner results, and records the quota', async () => {
    const d = deps(async () => spoonResponse({ results: [veggie, sneakyFish, markedMeat, dessert] }));
    const res = await handleApi(get('/api/search?q=noodles'), env(), undefined, d);
    const data = await body(res);
    expect(res.status).toBe(200);
    expect(data.results).toHaveLength(1);
    expect(data.results[0]).toMatchObject({ id: 1, minutes: 20, protein: 29, calories: 580, cuisines: ['Thai'] });
    expect(data.quota).toMatchObject({ left: 42.5, used: 7.5 });

    const quotaRes = await handleApi(get('/api/quota'), env(), undefined, d);
    expect((await body(quotaRes)).quota).toMatchObject({ left: 42.5 });
  });

  it('sends the key as a header, not in the URL', async () => {
    const d = deps(async () => spoonResponse({ results: [] }));
    await handleApi(get('/api/search?q=dal'), env(), undefined, d);
    const [url, init] = d.fetchMock.mock.calls[0];
    expect(url).not.toContain('test-key');
    expect((init as RequestInit).headers).toMatchObject({ 'x-api-key': 'test-key' });
  });

  it('serves a repeat search from the cache without calling Spoonacular', async () => {
    const d = deps(async () => spoonResponse({ results: [veggie] }));
    await handleApi(get('/api/search?cuisines=thai&maxTime=30'), env(), undefined, d);
    const res = await handleApi(get('/api/search?maxTime=30&cuisines=Thai'), env(), undefined, d);
    expect((await body(res)).results).toHaveLength(1);
    expect(d.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('makes one outside call for two identical searches at the same time', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const d = deps(async () => {
      await gate;
      return spoonResponse({ results: [veggie] });
    });
    const a = handleApi(get('/api/search?q=same'), env(), undefined, d);
    const b = handleApi(get('/api/search?q=same'), env(), undefined, d);
    release();
    const [ra, rb] = await Promise.all([a, b]);
    expect(ra.status).toBe(200);
    expect(rb.status).toBe(200);
    expect(d.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports a used-up quota clearly', async () => {
    const d = deps(async () => spoonResponse({ message: 'quota' }, 402, { left: '0', used: '50' }));
    const res = await handleApi(get('/api/search?q=anything'), env(), undefined, d);
    const data = await body(res);
    expect(res.status).toBe(429);
    expect(data.code).toBe('quota');
    expect(data.quota).toMatchObject({ left: 0 });
    expect(new Date(data.resetsAt).getUTCHours()).toBe(0);
  });

  it('rejects bad input before calling Spoonacular', async () => {
    const d = deps(async () => spoonResponse({}));
    const res = await handleApi(get('/api/search?cuisines=martian'), env(), undefined, d);
    expect(res.status).toBe(400);
    expect(d.fetchMock).not.toHaveBeenCalled();
  });

  it('says so when the key is missing', async () => {
    const d = deps(async () => spoonResponse({}));
    const res = await handleApi(get('/api/search?q=dal'), env({ SPOONACULAR_API_KEY: undefined }), undefined, d);
    expect(res.status).toBe(503);
    expect((await body(res)).code).toBe('not_configured');
  });

  it('does not cache failures', async () => {
    let calls = 0;
    const d = deps(async () => (++calls === 1 ? spoonResponse({}, 500) : spoonResponse({ results: [veggie] })));
    expect((await handleApi(get('/api/search?q=retry'), env(), undefined, d)).status).toBe(502);
    expect((await handleApi(get('/api/search?q=retry'), env(), undefined, d)).status).toBe(200);
  });
});

describe('/api/recipes/:id', () => {
  const info = {
    ...veggie,
    servings: 2,
    creditsText: 'Minimalist Baker',
    extendedIngredients: [
      { name: 'tofu', original: '400 g extra-firm tofu', amount: 400, unit: 'g' },
      { name: 'peanut butter', original: '3 tbsp peanut butter', amount: 3, unit: 'tbsp' },
    ],
    analyzedInstructions: [{ steps: [{ step: 'Press the tofu.' }, { step: 'Whisk the sauce.' }] }],
  };

  it('returns ingredients and steps, cached for the next view', async () => {
    const d = deps(async () => spoonResponse(info));
    const res = await handleApi(get('/api/recipes/1'), env(), undefined, d);
    const data = await body(res);
    expect(data).toMatchObject({ id: 1, servings: 2, protein: 29, steps: ['Press the tofu.', 'Whisk the sauce.'], nonVegTerm: null });
    expect(data.ingredients[0]).toEqual({ name: 'tofu', amount: 400, unit: 'g', original: '400 g extra-firm tofu' });
    const again = await handleApi(get('/api/recipes/1'), env(), undefined, d);
    expect((await body(again)).title).toBe(data.title);
    expect(d.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('flags a recipe whose ingredients are not vegetarian', async () => {
    const d = deps(async () =>
      spoonResponse({ ...info, extendedIngredients: [...info.extendedIngredients, { name: 'fish sauce', original: '1 tbsp fish sauce' }] }),
    );
    const data = await body(await handleApi(get('/api/recipes/1'), env(), undefined, d));
    expect(data.nonVegTerm).toBe('fish sauce');
  });

  it.each(['abc', '1;2', '-1', '1234567890'])('rejects id %s', async (id) => {
    const d = deps(async () => spoonResponse(info));
    expect((await handleApi(get(`/api/recipes/${id}`), env(), undefined, d)).status).toBe(400);
    expect(d.fetchMock).not.toHaveBeenCalled();
  });

  it('passes through not found', async () => {
    const d = deps(async () => spoonResponse({}, 404));
    expect((await handleApi(get('/api/recipes/999'), env(), undefined, d)).status).toBe(404);
  });
});
