import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { Env } from './env';

/**
 * Cloudflare Access sits in front of the whole app, so a request only reaches
 * the Worker after Google sign-in. As a second check, every API request must
 * carry a valid Access token for this application; otherwise it is refused.
 */

export type AuthResult = { ok: true; email: string } | { ok: false; status: 401 | 500; reason: string };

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

export async function authenticate(
  request: Request,
  env: Env,
  getKey: (teamDomain: string) => JWTVerifyGetKey = jwksFor,
): Promise<AuthResult> {
  const team = env.ACCESS_TEAM_DOMAIN?.trim();
  const aud = env.ACCESS_AUD?.trim();

  if (!team || !aud) {
    // Local development only. In production a missing setting fails closed.
    if (env.ENVIRONMENT === 'development') return { ok: true, email: DEV_EMAIL };
    return { ok: false, status: 500, reason: 'Access is not configured' };
  }
  if (!isValidTeamDomain(team)) {
    return { ok: false, status: 500, reason: 'ACCESS_TEAM_DOMAIN is not a cloudflareaccess.com domain' };
  }

  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) return { ok: false, status: 401, reason: 'Missing Access token' };

  try {
    const { payload } = await jwtVerify(token, getKey(team), {
      issuer: `https://${team}`,
      audience: aud,
    });
    const email = typeof payload.email === 'string' ? payload.email : null;
    if (!email) return { ok: false, status: 401, reason: 'Token has no email' };
    return { ok: true, email };
  } catch {
    return { ok: false, status: 401, reason: 'Invalid Access token' };
  }
}
