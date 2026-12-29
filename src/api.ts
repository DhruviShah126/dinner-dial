export type Me = { email: string };
export type Health = { ok: boolean; db: 'ok' | 'unconfigured' | 'error' };

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(path, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`${path} returned ${res.status}`);
  return (await res.json()) as T;
}

export const api = {
  me: () => getJson<Me>('/api/me'),
  health: () => getJson<Health>('/api/health'),
};
