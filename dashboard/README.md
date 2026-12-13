# Kashy's Ledger — Web & Mobile Dashboard

A matte, high-contrast investment intelligence dashboard built with **Next.js 16 (App Router + TypeScript)**, **Tailwind CSS v4**, **Yahoo Finance**, **RSS / Marketaux / NewsData.io feeds**, **Google Gemini**, and **Supabase**.

## Features
- **Curated Investment News + Refresh:** Combines India (`IN`), US (`US`), and Global (`GLOBAL`) RSS feeds, Yahoo Finance watchlist headlines, and quota-guarded **Marketaux** (20 req/day cap, 30–60 min cooldown) & **NewsData.io** (80 req/day cap, 10–30 min cooldown) feeds. Ranked and summarized by Gemini (`gemini-2.5-flash` with `gemini-2.5-flash-lite` / `gemini-2.0-flash` fallback) in deterministic newest-first order.
- **Live Stock Rates & Global Search:** Debounced `/` or `Ctrl+K` ticker search across US and Indian NSE/BSE stocks, live Market Pulse strip, and configurable Watchlist polling (`30s`, `60s`, `5m`, or manual).
- **Stock Analysis & Charts:** Interactive mouse/touch-scrubbable SVG price charts (`1D`–`5Y`), 8-metric fundamentals snapshot, recent ticker headlines, and on-demand **Gemini Equity Briefs**.
- **Quick Notes & Clippings:** Save notes with clipboard-pasted screenshots (`Ctrl+V`), mobile image uploads (stored in private **Supabase Storage** with 1-hour signed URLs), auto-extracted clickable links, tags, pinning, and lightbox preview.
- **Cloud Persistence & Security:** Preferences, Light/Dark matte theme, and notes sync across devices via **Supabase PostgreSQL**, protected by a zero-flash **DASHBOARD_PIN** lock gate and a top-bar **Lock** button.
- **Mobile-First PWA:** Sticky 4-tab bottom bar (`News`, `Watchlist`, `Analyze`, `Notes`) on phones and `manifest.json` for home-screen installation.

## Local Setup

1. Install dependencies:
   ```bash
   cd dashboard
   npm install
   ```
2. Create `.env.local` from `.env.example`:
   ```bash
   cp .env.example .env.local
   ```
   Configure your environment variables:
   - `GEMINI_API_KEY` — Google AI Studio key for news curation & equity briefs
   - `DASHBOARD_PIN` — Passcode locking the dashboard & API routes
   - `SUPABASE_URL` — Your Supabase Project URL (`https://<project>.supabase.co`)
   - `SUPABASE_SERVICE_ROLE_KEY` — Your Supabase Secret (`sb_secret_...`) or `service_role` key
   - `MARKETAUX_API_KEY` *(optional)* — Quota-guarded Marketaux token
   - `NEWSDATA_API_KEY` *(optional)* — Quota-guarded NewsData.io key
3. Initialize Supabase once by running [supabase/schema.sql](supabase/schema.sql) in your Supabase **SQL Editor** (creates `user_preferences`, `notes`, and the private `note-images` bucket).
4. Start the development server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Deploy Anywhere

### Option 1: Vercel (Recommended)
1. Push this repository to GitHub and import it in **Vercel**.
2. Set **Root Directory** to `dashboard`.
3. Add the environment variables above under **Project Settings → Environment Variables**.
4. Deploy.

### Option 2: Render
1. Create a **Blueprint** (using the root [`render.yaml`](../render.yaml)) or a **Web Service** with Root Directory set to `dashboard`.
2. Build Command: `npm install && npm run build` | Start Command: `npm run start`.
3. Add the environment variables above in Render's **Environment** tab.
