import type { ApiErrorBody, Quota, RecipeDetail, SearchResponse } from '../shared/types';
import { authenticate, type AccessContext } from './auth';
import { D1Cache, MemoryCache, dedupe, type Cache } from './cache';
import type { Env } from './env';
import { cacheKeyFor, parseSearchParams } from './params';
import { SpoonacularError, getRecipe, searchRecipes } from './spoonacular';

/** Spoonacular's terms allow caching its data for at most one hour. */
const SPOON_TTL_SECONDS = 3600;
const QUOTA_KEY = 'spoon:quota';

export type Deps = { cache: Cache; fetch: typeof fetch };

const localCache = new MemoryCache();

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

const fail = (status: number, body: ApiErrorBody) => json(body, status);

async function dbStatus(env: Env): Promise<'ok' | 'unconfigured' | 'error'> {
  if (!env.DB) return 'unconfigured';
  try {
    await env.DB.prepare('SELECT 1').first();
    return 'ok';
  } catch {
    return 'error';
  }
}

/** Cloudflare adds `access` to the context when Access protects this Worker. */
function accessFrom(ctx: unknown): AccessContext | undefined {
  const access = (ctx as { access?: unknown } | undefined)?.access as AccessContext | undefined;
  return access && typeof access.getIdentity === 'function' ? access : undefined;
}

function secondsUntilUtcMidnight(): number {
  const now = new Date();
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(60, Math.ceil((next - now.getTime()) / 1000));
}

async function readQuota(cache: Cache): Promise<Quota | null> {
  const raw = await cache.get(QUOTA_KEY);
  return raw ? (JSON.parse(raw) as Quota) : null;
}

async function saveQuota(cache: Cache, quota: Quota | null) {
  // Spoonacular's daily points reset at midnight UTC.
  if (quota) await cache.set(QUOTA_KEY, 'spoonacular', JSON.stringify(quota), secondsUntilUtcMidnight());
}

function spoonFailure(e: unknown): Response {
  if (e instanceof SpoonacularError) {
    if (e.kind === 'quota') {
      const resetsAt = new Date(Date.now() + secondsUntilUtcMidnight() * 1000).toISOString();
      return fail(429, { error: "Today's recipe-search allowance is used up.", code: 'quota', quota: e.quota, resetsAt });
    }
    if (e.kind === 'not_found') return fail(404, { error: 'Recipe not found', code: 'not_found' });
    if (e.kind === 'auth') return fail(502, { error: 'The Spoonacular API key was rejected', code: 'not_configured' });
  }
  return fail(502, { error: 'Recipe search is unavailable right now', code: 'upstream' });
}

async function handleSearch(url: URL, env: Env, deps: Deps): Promise<Response> {
  const parsed = parseSearchParams(url);
  if (!parsed.ok) return fail(400, { error: parsed.error, code: 'bad_request' });
  const key = cacheKeyFor(parsed.params);

  const hit = await deps.cache.get(key);
  if (hit) {
    const body = JSON.parse(hit) as Omit<SearchResponse, 'cached' | 'quota'>;
    return json({ ...body, cached: true, quota: await readQuota(deps.cache) } satisfies SearchResponse);
  }

  if (!env.SPOONACULAR_API_KEY) return fail(503, { error: 'SPOONACULAR_API_KEY is not set', code: 'not_configured' });
  const apiKey = env.SPOONACULAR_API_KEY;

  try {
    const result = await dedupe(key, async () => {
      const r = await searchRecipes(parsed.params, apiKey, deps.fetch);
      const stored = { results: r.results, totalResults: r.totalResults, hidden: r.hidden };
      await deps.cache.set(key, 'spoonacular', JSON.stringify(stored), SPOON_TTL_SECONDS);
      await saveQuota(deps.cache, r.quota);
      return { ...stored, quota: r.quota };
    });
    return json({ ...result, cached: false } satisfies SearchResponse);
  } catch (e) {
    if (e instanceof SpoonacularError) await saveQuota(deps.cache, e.quota);
    return spoonFailure(e);
  }
}

async function handleRecipe(idRaw: string, env: Env, deps: Deps): Promise<Response> {
  if (!/^\d{1,9}$/.test(idRaw)) return fail(400, { error: 'Invalid recipe id', code: 'bad_request' });
  const id = Number(idRaw);
  const key = `spoon:recipe:v1:${id}`;

  const hit = await deps.cache.get(key);
  if (hit) {
    return json({ ...JSON.parse(hit), cached: true, quota: await readQuota(deps.cache) } satisfies RecipeDetail);
  }

  if (!env.SPOONACULAR_API_KEY) return fail(503, { error: 'SPOONACULAR_API_KEY is not set', code: 'not_configured' });
  const apiKey = env.SPOONACULAR_API_KEY;

  try {
    const result = await dedupe(key, async () => {
      const r = await getRecipe(id, apiKey, deps.fetch);
      await deps.cache.set(key, 'spoonacular', JSON.stringify(r.recipe), SPOON_TTL_SECONDS);
      await saveQuota(deps.cache, r.quota);
      return { ...r.recipe, quota: r.quota };
    });
    return json({ ...result, cached: false } satisfies RecipeDetail);
  } catch (e) {
    if (e instanceof SpoonacularError) await saveQuota(deps.cache, e.quota);
    return spoonFailure(e);
  }
}

export async function handleApi(request: Request, env: Env, ctx?: unknown, deps?: Deps): Promise<Response> {
  const url = new URL(request.url);

  if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);

  const auth = await authenticate(request, env, accessFrom(ctx));
  if (!auth.ok) return json({ error: auth.reason, ...(auth.setup ? { setup: auth.setup } : {}) }, auth.status);

  const d: Deps = deps ?? { cache: env.DB ? new D1Cache(env.DB) : localCache, fetch: (...a) => fetch(...a) };

  const recipeMatch = /^\/api\/recipes\/([^/]+)$/.exec(url.pathname);
  if (recipeMatch) return handleRecipe(recipeMatch[1], env, d);

  switch (url.pathname) {
    case '/api/me':
      return json({ email: auth.email, via: auth.via });
    case '/api/health':
      return json({
        ok: true,
        db: await dbStatus(env),
        // Whether each key is set; never the keys themselves.
        keys: {
          spoonacular: Boolean(env.SPOONACULAR_API_KEY),
          gemini: Boolean(env.GEMINI_API_KEY),
          usda: Boolean(env.USDA_API_KEY),
        },
      });
    case '/api/quota':
      return json({ quota: await readQuota(d.cache) });
    case '/api/search':
      return handleSearch(url, env, d);
    default:
      return json({ error: 'Not found' }, 404);
  }
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/api/')) return handleApi(request, env, ctx);
    // Static files are normally served before the Worker runs; this is a fallback.
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
