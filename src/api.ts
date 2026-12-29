export type Me = { email: string; via: string };
export type Health = { ok: boolean; db: 'ok' | 'unconfigured' | 'error' };
export type SetupHint = { ACCESS_TEAM_DOMAIN: string; ACCESS_AUD: string };

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly setup?: SetupHint,
  ) {
    super(message);
  }
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(path, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    let body: { error?: string; setup?: SetupHint } = {};
    try {
      body = await res.json();
    } catch {
      // Not JSON (e.g. a sign-in page); keep the status only.
    }
    throw new ApiError(body.error ?? `${path} returned ${res.status}`, res.status, body.setup);
  }
  return (await res.json()) as T;
}

export const api = {
  me: () => getJson<Me>('/api/me'),
  health: () => getJson<Health>('/api/health'),
};
