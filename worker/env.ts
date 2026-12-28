export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  /** Zero Trust team domain, e.g. "yourteam.cloudflareaccess.com". */
  ACCESS_TEAM_DOMAIN: string;
  /** Application Audience (AUD) tag of the Access application. */
  ACCESS_AUD: string;
  /** "development" only for local `wrangler dev`; anything else is treated as production. */
  ENVIRONMENT: string;
  SPOONACULAR_API_KEY?: string;
  GEMINI_API_KEY?: string;
  USDA_API_KEY?: string;
}
