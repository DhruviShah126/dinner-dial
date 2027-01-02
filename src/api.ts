import type { ApiErrorBody, Quota, RecipeDetail, SearchResponse } from '../shared/types';

export type Me = { email: string; via: string };
export type Health = {
  ok: boolean;
  db: 'ok' | 'unconfigured' | 'error';
  keys?: { spoonacular: boolean; gemini: boolean; usda: boolean };
};
export type SetupHint = { ACCESS_TEAM_DOMAIN: string; ACCESS_AUD: string };

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: Partial<ApiErrorBody> & { setup?: SetupHint } = {},
  ) {
    super(message);
  }
  get setup() {
    return this.body.setup;
  }
}

// Spoonacular's terms allow keeping its data for at most an hour, so the
// phone-side copy (for instant back navigation) expires at the same age and
// lives only for this app session.
const PHONE_TTL_MS = 60 * 60 * 1000;

function fromSession<T>(key: string): T | undefined {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return undefined;
    const { at, value } = JSON.parse(raw) as { at: number; value: T };
    if (Date.now() - at > PHONE_TTL_MS) {
      sessionStorage.removeItem(key);
      return undefined;
    }
    return value;
  } catch {
    return undefined;
  }
}

function toSession(key: string, value: unknown) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), value }));
  } catch {
    // Storage full or unavailable: the app still works without it.
  }
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(path, { headers: { Accept: 'application/json' }, signal });
  if (!res.ok) {
    let body: Partial<ApiErrorBody> & { setup?: SetupHint } = {};
    try {
      body = await res.json();
    } catch {
      // Not JSON (e.g. a sign-in page); keep the status only.
    }
    throw new ApiError(body.error ?? `${path} returned ${res.status}`, res.status, body);
  }
  return (await res.json()) as T;
}

async function cached<T>(path: string, signal?: AbortSignal): Promise<T> {
  const key = `dd:${path}`;
  const hit = fromSession<T>(key);
  if (hit) return hit;
  const value = await getJson<T>(path, signal);
  toSession(key, value);
  return value;
}

export const api = {
  me: () => getJson<Me>('/api/me'),
  health: () => getJson<Health>('/api/health'),
  quota: () => getJson<{ quota: Quota | null }>('/api/quota'),
  search: (query: string, signal?: AbortSignal) => cached<SearchResponse>(`/api/search?${query}`, signal),
  recipe: (id: number, signal?: AbortSignal) => cached<RecipeDetail>(`/api/recipes/${id}`, signal),
};
