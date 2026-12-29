import { authenticate, type AccessContext } from './auth';
import type { Env } from './env';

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

export async function handleApi(request: Request, env: Env, ctx?: unknown): Promise<Response> {
  const url = new URL(request.url);

  if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);

  const auth = await authenticate(request, env, accessFrom(ctx));
  if (!auth.ok) return json({ error: auth.reason, ...(auth.setup ? { setup: auth.setup } : {}) }, auth.status);

  switch (url.pathname) {
    case '/api/me':
      return json({ email: auth.email, via: auth.via });
    case '/api/health':
      return json({ ok: true, db: await dbStatus(env) });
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
