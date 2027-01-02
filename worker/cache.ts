/**
 * Shared cache of outside API answers (D1 table api_cache), plus in-flight
 * dedupe so two identical requests at once make one outside call.
 */

export interface Cache {
  get(key: string): Promise<string | undefined>;
  set(key: string, source: string, body: string, ttlSeconds: number): Promise<void>;
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

export class D1Cache implements Cache {
  constructor(private readonly db: D1Database) {}

  async get(key: string): Promise<string | undefined> {
    const row = await this.db
      .prepare('SELECT body FROM api_cache WHERE key = ?1 AND expires_at > ?2')
      .bind(key, nowSeconds())
      .first<{ body: string }>();
    return row?.body;
  }

  async set(key: string, source: string, body: string, ttlSeconds: number): Promise<void> {
    const now = nowSeconds();
    await this.db.batch([
      this.db
        .prepare(
          'INSERT INTO api_cache (key, source, body, expires_at) VALUES (?1, ?2, ?3, ?4) ' +
            'ON CONFLICT(key) DO UPDATE SET source = excluded.source, body = excluded.body, expires_at = excluded.expires_at',
        )
        .bind(key, source, body, now + ttlSeconds),
      // Housekeeping: drop expired rows so the table stays small.
      this.db.prepare('DELETE FROM api_cache WHERE expires_at <= ?1').bind(now),
    ]);
  }
}

/** In-memory cache for tests and local runs without a database. */
export class MemoryCache implements Cache {
  private readonly rows = new Map<string, { body: string; expires: number }>();

  async get(key: string) {
    const row = this.rows.get(key);
    return row && row.expires > nowSeconds() ? row.body : undefined;
  }

  async set(key: string, _source: string, body: string, ttlSeconds: number) {
    this.rows.set(key, { body, expires: nowSeconds() + ttlSeconds });
  }
}

const inFlight = new Map<string, Promise<unknown>>();

/** Runs `work` once per key at a time; concurrent callers share the same result. */
export function dedupe<T>(key: string, work: () => Promise<T>): Promise<T> {
  const existing = inFlight.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const p = work().finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
}
