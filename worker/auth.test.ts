import { beforeAll, describe, expect, it } from 'vitest';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, type JWTVerifyGetKey } from 'jose';
import { authenticate, isValidTeamDomain } from './auth';
import type { Env } from './env';

const TEAM = 'dinnerdial.cloudflareaccess.com';
const AUD = 'test-aud-tag';

let privateKey: CryptoKey;
let getKey: () => JWTVerifyGetKey;

function env(overrides: Partial<Env> = {}): Env {
  return {
    ASSETS: {} as Fetcher,
    DB: undefined as unknown as D1Database,
    ACCESS_TEAM_DOMAIN: TEAM,
    ACCESS_AUD: AUD,
    ENVIRONMENT: 'production',
    ...overrides,
  };
}

function req(token?: string): Request {
  return new Request('https://dinner-dial.example/api/me', {
    headers: token ? { 'Cf-Access-Jwt-Assertion': token } : {},
  });
}

async function token(claims: { iss?: string; aud?: string; email?: string; exp?: string } = {}) {
  const jwt = new SignJWT(claims.email === undefined ? { email: 'me@example.com' } : { email: claims.email })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(claims.iss ?? `https://${TEAM}`)
    .setAudience(claims.aud ?? AUD)
    .setIssuedAt()
    .setExpirationTime(claims.exp ?? '1h');
  return jwt.sign(privateKey);
}

beforeAll(async () => {
  const pair = await generateKeyPair('RS256');
  privateKey = pair.privateKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'RS256' };
  const set = createLocalJWKSet({ keys: [jwk] });
  getKey = () => set;
});

describe('authenticate', () => {
  it('accepts a valid Access token and returns the email', async () => {
    const result = await authenticate(req(await token()), env(), getKey);
    expect(result).toEqual({ ok: true, email: 'me@example.com' });
  });

  it('rejects a request with no token', async () => {
    const result = await authenticate(req(), env(), getKey);
    expect(result).toMatchObject({ ok: false, status: 401 });
  });

  it('rejects a token for another application', async () => {
    const result = await authenticate(req(await token({ aud: 'other-app' })), env(), getKey);
    expect(result).toMatchObject({ ok: false, status: 401 });
  });

  it('rejects a token from another issuer', async () => {
    const result = await authenticate(req(await token({ iss: 'https://evil.cloudflareaccess.com' })), env(), getKey);
    expect(result).toMatchObject({ ok: false, status: 401 });
  });

  it('rejects an expired token', async () => {
    const result = await authenticate(req(await token({ exp: '-1m' })), env(), getKey);
    expect(result).toMatchObject({ ok: false, status: 401 });
  });

  it('rejects a garbage token', async () => {
    const result = await authenticate(req('not-a-jwt'), env(), getKey);
    expect(result).toMatchObject({ ok: false, status: 401 });
  });

  it('fails closed in production when Access is not configured', async () => {
    const result = await authenticate(req(), env({ ACCESS_TEAM_DOMAIN: '', ACCESS_AUD: '' }), getKey);
    expect(result).toMatchObject({ ok: false, status: 500 });
  });

  it('skips sign-in only in local development', async () => {
    const result = await authenticate(req(), env({ ACCESS_TEAM_DOMAIN: '', ACCESS_AUD: '', ENVIRONMENT: 'development' }), getKey);
    expect(result).toEqual({ ok: true, email: 'dev@localhost' });
  });

  it('refuses a team domain outside cloudflareaccess.com', async () => {
    const result = await authenticate(req(await token()), env({ ACCESS_TEAM_DOMAIN: 'example.com' }), getKey);
    expect(result).toMatchObject({ ok: false, status: 500 });
  });
});

describe('isValidTeamDomain', () => {
  it.each([
    ['team.cloudflareaccess.com', true],
    ['my-team.cloudflareaccess.com', true],
    ['cloudflareaccess.com', false],
    ['team.cloudflareaccess.com.evil.com', false],
    ['https://team.cloudflareaccess.com', false],
  ])('%s → %s', (domain, expected) => {
    expect(isValidTeamDomain(domain)).toBe(expected);
  });
});
