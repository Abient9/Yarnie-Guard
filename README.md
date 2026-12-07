# Yarnie

Yarnie is a crochet e-commerce storefront built at the Revnix hackathon in December 2026. It covers the full shop flow: browsing products, custom orders, checkout, customer accounts, and an admin panel for products, categories, orders and settings.

## What it does

- Storefront for handmade crochet products, with product and category pages
- Custom order requests, with tracking per request
- Checkout and order history for signed-in customers
- Admin panel: products, categories, orders, custom orders, settings, and an AI studio
- Auth with Supabase, including a protected account and admin area

## Stack

- TanStack Start (React 19, TypeScript, Vite) with TanStack Router and TanStack Query
- Tailwind CSS 4, Radix UI, Framer Motion
- Supabase for auth and data, via @supabase/supabase-js
- Google Gemini via @google/genai for the AI studio
- Bun as the package manager

## Run it locally

```bash
bun install
bun run dev
```

The app needs Supabase project keys and a Gemini API key in its environment before the shop, auth and AI studio work.

## Status

Built during a hackathon, so expect rough edges. The storefront, checkout, custom orders and admin flows are in place.
