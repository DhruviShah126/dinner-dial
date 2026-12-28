# Dinner Dial

Personal vegetarian dinner finder: search by protein, cuisine, time or what's in the fridge, and keep my own recipes in one place. Installable PWA for Pixel, on Cloudflare's free tier.

## Status

Phase 0: installable shell, Worker API with sign-in, database schema. See [docs/SETUP.md](docs/SETUP.md) to deploy it.

## Develop

```sh
npm install
npm test           # Worker and auth tests
npm run typecheck
npm run preview    # build + run app and API locally at http://localhost:8787
```

## Stack

- React + TypeScript + Vite, installable as a PWA
- One Cloudflare Worker serving the app and the `/api` routes
- Cloudflare D1 for the recipe library and API cache
- Cloudflare Access (Google sign-in) in front of everything
