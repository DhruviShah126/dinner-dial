# Setup

Anyone can run their own copy of Dinner Dial on their own free Cloudflare account. Each copy is private to its owner: sign-in allows only the email addresses you list.

This repo is public, so **nothing account-specific is committed**: your database ID lives in a git-ignored `wrangler.jsonc`, and everything else is a Worker secret.

## 1. Run it locally (optional)

```sh
npm install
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
4. Put the `database_id` it prints into your local `wrangler.jsonc`. Never commit that file (it's git-ignored).
5. Create the tables: `npm run db:migrate:remote`

## 3. First deploy

```sh
npm run deploy
```

It prints the app's address, `https://dinner-dial.<your-subdomain>.workers.dev`. Until step 4 is done, the API refuses every request (it fails closed), so the setup checks show errors. That's expected.

## 4. Sign-in with Cloudflare Access

1. In the Cloudflare dashboard, open **Zero Trust** and pick the **Free** plan (up to 50 users, $0). Choose a team name; your team domain is `<team>.cloudflareaccess.com`.
2. Under **Settings › Authentication**, add **Google** as a login method (or keep the one-time email PIN).
3. Go to **Workers & Pages › dinner-dial**, open its domains settings (**Domains**, or **Settings › Domains & Routes**) and choose **Enable Cloudflare Access** for all traffic.
4. Edit the Access policy so it allows **only your own email address**.
5. Open the Access application it created and copy its **Application Audience (AUD) tag**.
6. Store both values as Worker secrets (each command prompts for the value):
   ```sh
   npx wrangler secret put ACCESS_TEAM_DOMAIN   # e.g. yourteam.cloudflareaccess.com
   npx wrangler secret put ACCESS_AUD           # the AUD tag
   ```
   Secrets take effect immediately; no redeploy needed.

## 5. API keys (needed from Phase 1 on)

```sh
npx wrangler secret put SPOONACULAR_API_KEY   # spoonacular.com/food-api
npx wrangler secret put GEMINI_API_KEY        # aistudio.google.com
npx wrangler secret put USDA_API_KEY          # fdc.nal.usda.gov/api-key-signup
```

For local runs, put the same keys in `.dev.vars` (git-ignored). Never paste keys into issues, pull requests, commits or chat.

## 6. Install on your phone

1. Open the app's workers.dev address in Chrome on the phone and sign in.
2. Check the "Setup checks" box shows the API reachable, the database `ok` and your email.
3. Chrome menu (⋮) › **Install app** (or **Add to home screen**).

Phase 0 is done when the installed app opens from the home screen, asks you to sign in, and the setup checks all pass.

## Keeping the public repo safe

- In the GitHub repo's **Settings › Code security**, turn on **Secret scanning** with **Push protection**, plus **Dependabot alerts** and **security updates** (free for public repos).
- CI fails if `npm audit` finds a moderate or worse advisory; Dependabot opens weekly update PRs.
- Before committing, `git status` should never list `wrangler.jsonc`, `.dev.vars` or `.env` files.
