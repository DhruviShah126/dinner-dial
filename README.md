# Dinner Dial

Personal vegetarian dinner finder: search by protein, cuisine, time or what's in the fridge, and keep my own recipes in one place. Installable PWA for Pixel, on Cloudflare's free tier.

## Status

Planning done; building in phases (see pull requests).

## Stack

- React + TypeScript + Vite, installable as a PWA
- One Cloudflare Worker serving the app and the `/api` routes
- Cloudflare D1 for the recipe library and API cache
- Cloudflare Access (Google sign-in) in front of everything
