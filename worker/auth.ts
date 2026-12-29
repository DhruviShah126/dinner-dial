import { createRemoteJWKSet, decodeJwt, jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { Env } from './env';

/**
 * Cloudflare Access sits in front of the whole app, so a request only reaches
 * the Worker after sign-in. As a second check, every API request must prove it
 * came through Access for this application; otherwise it is refused.
 *
 * Two ways to prove it, in order:
 *  1. ctx.access, set by Cloudflare itself when Access protects this Worker.
 *     It cannot be forged by a client. (Cloudflare documents that it may not be
 *     passed to Workers that also serve static assets, hence the fallback.)
 *  2. The Cf-Access-Jwt-Assertion token, verified against ACCESS_TEAM_DOMAIN and
 *     ACCESS_AUD (Worker secrets).
 */

/** The part of Cloudflare's ctx.access object this app uses. */
export type AccessContext = {
  aud?: string;
  getIdentity(): Promise<{ email?: string } | null | undefined>;
};

/** Values to store as Worker secrets; identifiers, not credentials. */
export type SetupHint = { ACCESS_TEAM_DOMAIN: string; ACCESS_AUD: string };

export type AuthResult =
  | { ok: true; email: string; via: 'ctx.access' | 'jwt' | 'development' }
  | { ok: false; status: 401 | 500; reason: string; setup?: SetupHint };

const DEV_EMAIL = 'dev@localhost';
const jwksCache = new Map<string, JWTVerifyGetKey>();

function jwksFor(teamDomain: string): JWTVerifyGetKey {
  let jwks = jwksCache.get(teamDomain);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(`https://${teamDomain}/cdn-cgi/access/certs`));
    jwksCache.set(teamDomain, jwks);
  }
  return jwks;
}

export function isValidTeamDomain(domain: string): boolean {
  return /^[a-z0-9-]+\.cloudflareaccess\.com$/.test(domain);
}

/**
 * Reads the team domain and AUD from an Access token WITHOUT trusting it.
 * Used only to tell the owner which secrets to set; never to authenticate.
 */
export function setupHintFromToken(token: string): SetupHint | undefined {
  try {
    const { iss, aud } = decodeJwt(token);
    const team = typeof iss === 'string' ? iss.replace(/^https:\/\//, '') : '';
    const audience = Array.isArray(aud) ? aud[0] : aud;
    if (!isValidTeamDomain(team) || typeof audience !== 'string' || !/^[a-f0-9]{64}$/.test(audience)) {
      return undefined;
    }
    return { ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: audience };
  } catch {
    return undefined;
  }
}

export async function authenticate(
  request: Request,
  env: Env,
  access?: AccessContext,
  getKey: (teamDomain: string) => JWTVerifyGetKey = jwksFor,
): Promise<AuthResult> {
  // 1. Set by Cloudflare when Access protects this Worker.
  if (access) {
    try {
      const identity = await access.getIdentity();
      if (identity?.email) return { ok: true, email: identity.email, via: 'ctx.access' };
    } catch {
      // Fall through to the token check.
    }
  }

  const team = env.ACCESS_TEAM_DOMAIN?.trim();
  const aud = env.ACCESS_AUD?.trim();
  const token = request.headers.get('Cf-Access-Jwt-Assertion');

  if (!team || !aud) {
    // Local development only. In production a missing setting fails closed.
    if (env.ENVIRONMENT === 'development') return { ok: true, email: DEV_EMAIL, via: 'development' };
    // Only someone already signed in through Access gets this far with a token,
    // so showing them the app's own identifiers is safe and saves a dashboard hunt.
    const setup = token ? setupHintFromToken(token) : undefined;
    return { ok: false, status: 500, reason: 'Access is not configured', ...(setup ? { setup } : {}) };
  }
  if (!isValidTeamDomain(team)) {
    return { ok: false, status: 500, reason: 'ACCESS_TEAM_DOMAIN is not a cloudflareaccess.com domain' };
  }

  // 2. Verify the token.
  if (!token) return { ok: false, status: 401, reason: 'Missing Access token' };
  try {
    const { payload } = await jwtVerify(token, getKey(team), {
      issuer: `https://${team}`,
      audience: aud,
    });
    const email = typeof payload.email === 'string' ? payload.email : null;
    if (!email) return { ok: false, status: 401, reason: 'Token has no email' };
    return { ok: true, email, via: 'jwt' };
  } catch {
    return { ok: false, status: 401, reason: 'Invalid Access token' };
  }
}
