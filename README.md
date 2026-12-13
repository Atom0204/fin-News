# Kashy's Ledger

Personal financial intelligence, live equity rates, AI stock analysis, and cloud-synced quick notes — built with **Next.js 16 (App Router + TypeScript)**, **Tailwind CSS**, **Google Gemini**, **Yahoo Finance**, and **Supabase**.

## Repository Structure

```text
├── dashboard/                 # Next.js web & mobile PWA application
│   ├── public/manifest.json   # PWA metadata
│   ├── src/
│   │   ├── app/               # Pages & PIN-protected API routes
│   │   ├── components/        # TopNav, NewsFeed, Watchlist, StockChart, NotesPanel, PreferencesDrawer
│   │   ├── lib/               # Gemini, Yahoo Finance, RSS/Marketaux/NewsData, Supabase helpers
│   │   └── types/             # Shared TypeScript interfaces
│   ├── supabase/schema.sql    # One-time PostgreSQL + Storage bucket setup
│   ├── .env.example           # Environment variable template
│   └── README.md              # App setup & deployment guide
└── render.yaml                # Render deployment blueprint
```

## Key Features
- **Financial & Investment News Feed:** Aggregates India, US, and Global RSS feeds, Yahoo Finance watchlist headlines, and quota-guarded **Marketaux** & **NewsData.io** feeds, curated by **Google Gemini** (`gemini-2.5-flash` with automatic fallbacks) and controlled by a manual **Refresh News** button.
- **Live Stock Rates & Search:** Search US (`AAPL`, `NVDA`) and Indian NSE/BSE (`RELIANCE.NS`, `TCS.NS`) equities, pin stocks to a live-polling Watchlist, and monitor major market indices.
- **Interactive Stock Analysis:** Touch-scrubbable timeframe charts (`1D`–`5Y`), valuation fundamentals, company news, and on-demand **Gemini Equity Briefs** (Bull Case, Bear Case, Valuation Context, Catalysts).
- **Quick Notes & Clippings:** Write investment notes, paste screenshots directly from clipboard (`Ctrl+V`) or pick mobile images, attach or auto-extract clickable links, pin/edit/search notes, and view images in a lightbox.
- **Cloud-Persistent Preferences & Lock Security:** Saves your preferences, watchlist, Light/Dark matte theme, and notes in **Supabase PostgreSQL + Storage** behind a zero-flash **DASHBOARD_PIN** lock screen and top-bar **Lock** button.
- **Matte Dual Themes & Mobile-First Layout:** Matte Light mode (Snow Drift, Mirage, River Bed, Light Mustard) and matte Dark mode (Black, Charcoal, Burning Orange, Green), plus a 4-tab bottom navigation bar for phones.

## Quick Start

See [dashboard/README.md](dashboard/README.md) for local setup, Supabase SQL initialization, and deployment to **Vercel** or **Render**.
