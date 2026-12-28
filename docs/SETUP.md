# Setup

The steps only you can do: accounts, keys and sign-in. Everything here is on free tiers.

## 1. Run it locally (optional)

```sh
npm install
cp .dev.vars.example .dev.vars        # ENVIRONMENT=development skips sign-in locally
npm run db:migrate:local
npm run preview                       # builds, then serves app + API at http://localhost:8787
```

For fast frontend work, run `npx wrangler dev` in one terminal and `npm run dev` in another; Vite forwards `/api` to the Worker.

## 2. Cloudflare account and database

1. Create a free Cloudflare account and run `npx wrangler login`.
2. Create the database:
   ```sh
   npx wrangler d1 create dinner-dial
   ```
3. Copy the `database_id` it prints into `wrangler.jsonc` (replace `REPLACE_WITH_D1_DATABASE_ID`). The ID is not a secret.
4. Create the tables: `npm run db:migrate:remote`

## 3. First deploy

```sh
npm run deploy
```

It prints the app's address, `https://dinner-dial.<your-subdomain>.workers.dev`. Until step 4 is done, the API refuses every request (it fails closed), so the setup checks will show errors. That's expected.

## 4. Sign-in with Cloudflare Access

1. In the Cloudflare dashboard, open **Zero Trust** and pick the **Free** plan (up to 50 users, $0). Choose a team name; your team domain is `<team>.cloudflareaccess.com`.
2. Under **Settings › Authentication**, add **Google** as a login method (or keep the one-time email PIN).
3. Go to **Workers & Pages › dinner-dial**, open its domains settings (**Domains**, or **Settings › Domains & Routes**) and choose **Enable Cloudflare Access** for all traffic.
4. Edit the Access policy so it allows **only your email address**.
5. Open the Access application it created and copy its **Application Audience (AUD) tag**.
6. Put both values in `wrangler.jsonc` under `vars`:
   ```jsonc
   "ACCESS_TEAM_DOMAIN": "<team>.cloudflareaccess.com",
   "ACCESS_AUD": "<the AUD tag>"
   ```
   These identify the app, they are not secrets.
7. `npm run deploy` again.

## 5. API keys (needed from Phase 1 on)

Keys are stored as Worker secrets, never in the repo or in chat:

```sh
npx wrangler secret put SPOONACULAR_API_KEY   # spoonacular.com/food-api
npx wrangler secret put GEMINI_API_KEY        # aistudio.google.com
npx wrangler secret put USDA_API_KEY          # fdc.nal.usda.gov/api-key-signup
```

For local runs, put the same keys in `.dev.vars` (git-ignored).

## 6. Install on the Pixel

1. Open the app's workers.dev address in Chrome on the phone and sign in.
2. Check the "Setup checks" box shows the API reachable, the database `ok` and your email.
3. Chrome menu (⋮) › **Install app** (or **Add to home screen**).

Phase 0 is done when the installed app opens from the home screen, asks you to sign in, and the setup checks all pass.

## Optional: deploy on every merge

In the dashboard, **Workers & Pages › dinner-dial › Settings › Builds**, connect the GitHub repo so each merge to `main` builds and deploys automatically (build command `npm run build`, deploy command `npx wrangler deploy`).
