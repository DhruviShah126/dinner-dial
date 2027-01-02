import { describe, expect, it } from 'vitest';
import worker, { handleApi } from './index';
import type { Env } from './env';

function devEnv(db?: Partial<D1Database>): Env {
  return {
    ASSETS: { fetch: async () => new Response('static file') } as unknown as Fetcher,
    DB: db as D1Database,
    ACCESS_TEAM_DOMAIN: '',
    ACCESS_AUD: '',
    ENVIRONMENT: 'development',
  };
}

const okDb = { prepare: () => ({ first: async () => ({ 1: 1 }) }) } as unknown as D1Database;
const brokenDb = {
  prepare: () => ({
    first: async () => {
      throw new Error('down');
    },
  }),
} as unknown as D1Database;

const get = (path: string, init?: RequestInit) => new Request(`https://dinner-dial.example${path}`, init);

describe('API', () => {
  it('returns the signed-in email', async () => {
    const res = await handleApi(get('/api/me'), devEnv(okDb));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ email: 'dev@localhost', via: 'development' });
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('reports database health', async () => {
    expect(await (await handleApi(get('/api/health'), devEnv(okDb))).json()).toMatchObject({ ok: true, db: 'ok' });
    expect(await (await handleApi(get('/api/health'), devEnv(brokenDb))).json()).toMatchObject({ ok: true, db: 'error' });
    expect(await (await handleApi(get('/api/health'), devEnv())).json()).toMatchObject({ ok: true, db: 'unconfigured' });
  });

  it('reports which keys are set without revealing them', async () => {
    const env = { ...devEnv(okDb), SPOONACULAR_API_KEY: 'secret-value' };
    const text = await (await handleApi(get('/api/health'), env)).text();
    expect(JSON.parse(text).keys).toEqual({ spoonacular: true, gemini: false, usda: false });
    expect(text).not.toContain('secret-value');
  });

  it('returns 404 for unknown API routes', async () => {
    expect((await handleApi(get('/api/nope'), devEnv(okDb))).status).toBe(404);
  });

  it('rejects methods other than GET for now', async () => {
    expect((await handleApi(get('/api/me', { method: 'POST' }), devEnv(okDb))).status).toBe(405);
  });

  it('refuses API calls in production without Access configured', async () => {
    const env = { ...devEnv(okDb), ENVIRONMENT: 'production' };
    const res = await handleApi(get('/api/me'), env);
    expect(res.status).toBe(500);
  });

  it('uses ctx.access when Cloudflare provides it', async () => {
    const env = { ...devEnv(okDb), ENVIRONMENT: 'production' };
    const ctx = { access: { aud: 'x', getIdentity: async () => ({ email: 'me@example.com' }) } };
    const res = await handleApi(get('/api/me'), env, ctx);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ email: 'me@example.com', via: 'ctx.access' });
  });

  it('hands non-API paths to static assets', async () => {
    const res = await worker.fetch(get('/') as Parameters<typeof worker.fetch>[0], devEnv(okDb), {} as ExecutionContext);
    expect(await res.text()).toBe('static file');
  });
});
