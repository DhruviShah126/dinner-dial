# Setup

Anyone can run their own copy of Dinner Dial on their own free Cloudflare account. Each copy is private to its owner: sign-in allows only the people you choose.

This repo is public, so **nothing account-specific is committed**: your database ID lives in a git-ignored `wrangler.jsonc`, and the sign-in identifiers are Worker secrets.

Dashboard names below were checked against Cloudflare's docs in December 2026. Cloudflare reorganises its dashboard often; if a name doesn't match, use the dashboard's search box.

## 0. Before you start

- **Node 26** (the current LTS). With nvm: `nvm install 26 && nvm use 26`.
- Install exactly the audited versions: `npm ci`. If the build ever says "Cannot find native binding", run `rm -rf node_modules && npm ci`. Do **not** delete `package-lock.json`; it pins the audited versions.

## 1. Run it locally (optional)

```sh
npm ci
cp wrangler.example.jsonc wrangler.jsonc   # git-ignored
cp .dev.vars.example .dev.vars             # git-ignored; ENVIRONMENT=development skips sign-in locally
npm run db:migrate:local
npm run preview                            # builds, then serves app + API at http://localhost:8787
```

For fast frontend work, run `npx wrangler dev` in one terminal and `npm run dev` in another; Vite forwards `/api` to the Worker.

## 2. Cloudflare account and database

1. Create a free Cloudflare account and run `npx wrangler login`.
2. `cp wrangler.example.jsonc wrangler.jsonc` if you haven't already.
3. Create the database:
   ```sh
   npx wrangler d1 create dinner-dial
   ```
4. Put the `database_id` it prints into your local `wrangler.jsonc` (check it's the full ID: five groups, the last one 12 characters). Never commit that file; it's git-ignored.
5. Create the tables: `npm run db:migrate:remote`

## 3. First deploy

```sh
npm run deploy
```

The first time, Wrangler asks for a **workers.dev subdomain**. It's account-wide, public and effectively permanent (the installed app is tied to it), so pick something neutral, not your name, e.g. `pantry-dial-91`.

Deploy prints the app's address, `https://dinner-dial.<subdomain>.workers.dev`. Until step 4 is done, the API refuses every request (it fails closed). That's expected.

## 4. Sign-in with Cloudflare Access

1. Open your Workers list directly: `https://dash.cloudflare.com/?to=/:account/workers-and-pages` (or search the dashboard for `dinner-dial`).
2. Select **dinner-dial**, open the **Domains** tab, and choose **Enable Cloudflare Access** on the workers.dev row (newer dashboards may show an **Access** tab with **Protect this Worker behind Access** instead).
   - Scope: **All traffic**.
   - Policy: **Cloudflare account**, so only you, signing in with your Cloudflare login, get in. (Check the policy, named `dinner-dial - Production`, doesn't allow anyone broader.)
   - Session duration: **1 week** suits weekly use; saved recipes stay available offline when it expires.
3. Open the app's address. After signing in, the app shows a **"One step left"** box with your two values and the commands to store them:
   ```sh
   npx wrangler secret put ACCESS_TEAM_DOMAIN   # paste the team domain it shows
   npx wrangler secret put ACCESS_AUD           # paste the AUD tag it shows
   ```
   Each command prompts for the value. They're identifiers, not passwords; storing them as secrets just keeps them out of this public repo. Secrets apply immediately; reload the page.
   - If Cloudflare passes your identity to the Worker directly, the box never appears and the setup checks say `via ctx.access`. Nothing to store.
   - To find the values by hand instead: team name under **Zero Trust › Settings › Team name and domain**; AUD tag on the app under **Zero Trust › Access controls › Applications**.

Optional login methods live under **Zero Trust › Integrations › Identity providers**: **One-time PIN** (code by email) or **Passkey** (phone fingerprint or screen lock). Google works too but needs an OAuth app in Google Cloud Console; not worth it for one person.

## 5. API keys (needed from Phase 1 on)

```sh
npx wrangler secret put SPOONACULAR_API_KEY   # spoonacular.com/food-api
npx wrangler secret put GEMINI_API_KEY        # aistudio.google.com
npx wrangler secret put USDA_API_KEY          # fdc.nal.usda.gov/api-key-signup
```

For local runs, put the same keys in `.dev.vars` (git-ignored).

## 6. Install on your phone

1. Open the app's workers.dev address in Chrome on the phone and sign in.
2. Check the **Setup checks** box shows the API reachable, the database `ok` and your email.
3. Chrome menu (⋮) › **Install app** (or **Add to home screen**).

Phase 0 is done when the installed app opens from the home screen, asks you to sign in, and the setup checks all pass.

## Account security

The incidents that hit big providers usually start with stolen logins or data shared through support tools, not the platform itself. So:

- **Passkey or hardware-key sign-in** on your Cloudflare and GitHub accounts (each account's security settings). Turn off SMS as a second factor if a stronger one is set.
- **Never put keys, tokens or passwords in a support ticket, issue, pull request, commit or chat.** They go only into `npx wrangler secret put` or `.dev.vars`.
- **Scoped API tokens only.** If you ever automate deploys, create a Cloudflare API token limited to this Worker and D1 database; never use the Global API Key.
- **Review who can sign in** occasionally: the `dinner-dial - Production` Access policy should list only you.

## Keeping the public repo safe

- In the GitHub repo's **Settings › Code security**, turn on **Secret scanning** with **Push protection**, plus **Dependabot alerts** and **security updates** (free for public repos).
- CI fails if `npm audit` finds a moderate or worse advisory; Dependabot opens weekly update PRs.
- Before committing, `git status` should never list `wrangler.jsonc`, `.dev.vars` or `.env` files.
