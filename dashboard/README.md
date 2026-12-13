# Aurelia Ledger — Financial News & Stock Intelligence Dashboard

A minimal, editorial-styled investment dashboard built with **Next.js (App Router + TypeScript)**, **Tailwind CSS**, **Yahoo Finance**, **RSS financial feeds**, and **Google Gemini**.

## Features
- **Investment News Feed + Refresh Button:** Aggregates India, US, and Global market RSS feeds, curates & summarizes stories via Gemini according to your preferences, and supports force-refreshing on demand.
- **Live Stock Rates & Global Search:** Search US (`AAPL`, `NVDA`) and Indian NSE/BSE (`RELIANCE.NS`, `TCS.NS`) equities, pin favorites to a live-polling Watchlist, and track major market indices.
- **Interactive Stock Analysis:** Responsive timeframe price charts (`1D`–`5Y`), key valuation ratios, recent company headlines, and on-demand **Gemini Equity Briefs** (Bull Case, Bear Case, Valuation Context, Catalysts).
- **Preferences Drawer:** Customize target markets, focus topics, pinned watchlist tickers, quote auto-refresh interval, and AI summary depth with JSON export/import.

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and add your Gemini API key:
   ```bash
   cp .env.example .env.local
   ```
   Set:
   - `GEMINI_API_KEY=your_google_gemini_api_key`
   - `DASHBOARD_PIN=` *(optional passcode if deploying publicly)*
   - `MARKETAUX_API_KEY=` *(optional; quota-guarded for 25 req/day free tier)*
   - `NEWSDATA_API_KEY=` *(optional; quota-guarded for NewsData.io free tier)*
3. Run the development server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Deploy Anywhere (Vercel)
1. Push the `dashboard` folder (or repo with Root Directory set to `dashboard`) to GitHub.
2. Import the project into **Vercel**.
3. Add `GEMINI_API_KEY` (and optionally `DASHBOARD_PIN`) under **Project Settings → Environment Variables**.
4. Deploy — your dashboard will be accessible over HTTPS on desktop and mobile anywhere.
