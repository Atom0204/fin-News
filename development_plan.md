# Investment & Financial Intelligence Dashboard — Development Plan

A minimal, editorial-grade personal investment dashboard combining **Curated Financial News** (with on-demand refresh), **Live Stock Quotes & Search** (US + Indian NSE/BSE markets), **AI Stock Analysis** powered by **Google Gemini**, and **Customizable Preferences** — designed to deploy cleanly to the cloud so you can access it from any device.

---

## 1. Visual Design System & Theme

Inspired by modern wealth-management and financial editorial interfaces (warm paper tones, crisp ink contrast, and calm institutional accents):

### Color Palette
| Role | Color Name | Hex | Usage |
| :--- | :--- | :--- | :--- |
| **Primary Background** | Warm Alabaster / Soft Beige | `#F7F5F0` | Page canvas, app shell |
| **Card / Surface** | Warm Ivory / Off-White | `#FFFDF9` | News cards, stock panels, modals |
| **Subtle Border / Divider** | Warm Sand | `#E6E1D6` | Card outlines, table hairlines, inputs |
| **Primary Dark Contrast** | Deep Charcoal Ink | `#181A1B` | Primary headings, active metrics, dark buttons |
| **Secondary Dark Text** | Muted Slate | `#5A5D62` | Metadata, timestamps, subtitles |
| **3rd Accent Color** | Deep Forest Emerald | `#1F5E4B` | Active tabs, primary CTAs, focus rings, AI insight badges |
| **Market Semantic (Up / Down)** | Sage Green / Terracotta | `#1E7A55` / `#B5473A` | Price deltas (restrained, non-neon tones) |

### Typography & Layout Principles
- **Headlines:** `Newsreader` or `Lora` (subtle editorial serif for market briefs & section headers).
- **UI & Body:** `Inter` or `Plus Jakarta Sans` for clean readability.
- **Financial Numbers:** `JetBrains Mono` / `tabular-nums` so prices, percentages, and ratios align cleanly in tables and tickers.
- **Layout Structure:**
  - **Top Utility Bar:** Brand mark, Global Stock Search (`/` or `Ctrl+K`), Live Market Pulse Strip (e.g., NIFTY 50, SENSEX, S&P 500, NASDAQ, Gold/USD-INR), **Refresh News** button, and **Preferences** drawer trigger.
  - **Main Workspace (2-Column Asymmetric Grid on Desktop, Stacked on Mobile):**
    - **Left / Primary Column (~60%):** **Investment News Feed** (filterable by asset class/sector, AI "Why It Matters" tags, sentiment badge, manual Refresh button with last-synced timestamp).
    - **Right / Intelligence Column (~40%):** **Watchlist (Live Rates)** + **Active Stock Deep-Dive & Gemini AI Analysis** panel (interactive price chart, key valuation metrics, Bull/Bear AI thesis).

---

## 2. Tech Stack & Architecture (Deploy Anywhere)

| Layer | Choice | Why It Fits |
| :--- | :--- | :--- |
| **Framework** | **Next.js (App Router, TypeScript)** | Single codebase for frontend UI + secure server-side API routes (keeps your `GEMINI_API_KEY` hidden on the server, never exposed in browser JS). |
| **Styling & UI** | **Tailwind CSS + Lucide Icons** | Exact custom beige/charcoal/forest palette via CSS variables, fast responsive layout. |
| **Charts** | **TradingView Lightweight Charts** or **Recharts** | Crisp, interactive candlestick/area price charts with hover tooltips and timeframe switching (`1D`, `1W`, `1M`, `6M`, `1Y`, `5Y`). |
| **AI Engine** | **Google Gemini API (`@google/genai`)** | Powers personalized news ranking/summarization and structured stock analysis reports. |
| **Market Data (Live Rates & Search)** | **Yahoo Finance (`yahoo-finance2` server-side)** + optional **Finnhub API (Free Tier)** | Supports both US stocks (`AAPL`, `NVDA`) and Indian NSE/BSE stocks (`RELIANCE.NS`, `TCS.NS`, `^NSEI`) without scraping issues; Finnhub acts as an optional fast backup for US quotes. |
| **Financial News Aggregation** | **Curated Financial RSS Feeds** (Moneycontrol, LiveMint, Economic Times, CNBC, Reuters/Google Finance RSS, Yahoo Finance RSS) + optional **Finnhub Company News** | Zero paywall/scraping fragility; server fetches feeds in parallel and passes top articles to Gemini for investment-relevance filtering and 2-line summaries. |
| **Preferences Persistence** | **Browser `localStorage` (Day 1) + Optional Cloud Sync (Supabase / Vercel KV)** | Works instantly with zero database setup, with an easy upgrade path if you want preferences synced across phone & laptop. |
| **Hosting & Deployment** | **Vercel (Free Hobby Tier)** (or Docker / Netlify / Railway) | Push to GitHub -> live HTTPS URL accessible anywhere on phone, tablet, or desktop. |

---

## 3. Core Features & Data Flow

### A. Financial & Investment News Feed (with Refresh Button)
- **How it works:**
  1. Clicking **Refresh News** (or loading the dashboard) hits `POST /api/news` with your current **Preferences** (topics, markets, watchlist tickers).
  2. The server fetches fresh articles in parallel from curated financial RSS feeds & market news sources, deduplicates them, and caches for a short window (bypassed whenever you click **Refresh**).
  3. **Gemini AI Filtering & Digest:** Gemini scores each item for investment relevance, tags the category (`Equities`, `Macro & Rates`, `Earnings`, `Commodities`, `Crypto`, `India Markets`, `Global`), assigns a subtle sentiment (`Bullish`, `Bearish`, `Neutral`), and writes a crisp 1–2 sentence investor takeaway.
- **UI Controls:**
  - Explicit **Refresh News** button with spinner + `"Updated 2m ago"` timestamp.
  - Category filter pills & keyword filter inside the feed.
  - "Ask Gemini about this story" quick-expand option for deeper market impact context.

### B. Live Stock Rates, Search & Watchlist
- **Global Stock Search (`/api/stocks/search?q=...`):**
  - Debounced search bar supporting ticker symbols and company names across global exchanges (e.g., `AAPL`, `MSFT`, `RELIANCE.NS`, `INFY.NS`, `BTC-USD`).
  - Clicking any result loads it into the **Stock Analysis** workspace or adds it to your **Watchlist** with 1 click.
- **Live Stock Rates (`/api/stocks/quote?symbols=...`):**
  - Displays current price, currency, absolute change, `%` change, market state (`OPEN` / `CLOSED` / `PRE`), and day range.
  - **Auto-refresh toggle** (e.g., every 30s–60s when market is open) **plus** a manual refresh icon so you have live rates without burning rate limits.
- **Market Pulse Strip:**
  - Compact top strip tracking key benchmarks you care about (e.g., `NIFTY 50`, `S&P 500`, `NASDAQ`, `Gold`, `USD/INR`).

### C. Interactive Stock Analysis (Data + Gemini AI)
When you select a stock (via Search or Watchlist), the Stock Analysis view shows:
1. **Price & Volume Chart:** Interactive area/line/candlestick chart across `1D`, `5D`, `1M`, `6M`, `1Y`, `5Y`.
2. **Fundamental Snapshot Grid:** Market Cap, P/E Ratio, Forward P/E, EPS, 52-Week High/Low, Dividend Yield, Beta, Volume vs. Avg Volume.
3. **Latest Company-Specific News:** Headlines specifically tied to that ticker.
4. **Gemini AI Investment Brief (`/api/stocks/analyze`):**
   - Triggered on demand ("Generate AI Analysis") so you control API usage.
   - Feeds real-time quote, fundamentals, and recent company news into Gemini to output structured JSON rendered cleanly as cards:
     - **Business & Momentum Summary**
     - **Bull Case (Key Growth Drivers)**
     - **Bear Case (Risks & Headwinds)**
     - **Valuation & Technical Context**
     - **Key Catalysts to Watch**
     - *(Includes a subtle disclaimer noting informational/research purposes, not regulated financial advice.)*

### D. Preferences Settings Panel
Accessible via a clean slide-over drawer or `/settings` modal:
- **Markets & Regions:** India (NSE/BSE), US (NYSE/NASDAQ), Global Macro.
- **Investment Focus Topics:** Equities, Index ETFs, Tech & AI, Banking & Finance, Energy/Commodities, Crypto, Central Banks & Interest Rates, IPOs & Earnings.
- **Watchlist Management:** Add/remove/reorder pinned tickers and benchmark indices.
- **News & Refresh Behavior:** Preferred refresh cadence, max articles per refresh, AI summary length (`Concise` vs. `Detailed`).
- **Live Quote Polling:** Auto-refresh interval (`Off`, `30s`, `60s`, `5m`) and preferred display formatting.
- **Reset / Export / Import Preferences:** Download or paste a JSON config so you can easily carry your settings between devices even without a database.

---

## 4. Proposed Folder Structure

```text
planner/
├── development_plan.md
└── dashboard/                      # Next.js App Router project
    ├── .env.example                # GEMINI_API_KEY, optional FINNHUB_API_KEY
    ├── package.json
    ├── next.config.ts
    └── src/
        ├── app/
        │   ├── layout.tsx          # Fonts, Beige/Off-white theme shell
        │   ├── page.tsx            # Main Interactive Dashboard
        │   └── api/
        │       ├── news/route.ts           # Fetch RSS/news + Gemini curation & summaries
        │       ├── stocks/
        │       │   ├── search/route.ts     # Ticker & company autocomplete
        │       │   ├── quote/route.ts      # Live quotes & historical chart data
        │       │   └── analyze/route.ts    # Gemini AI structured stock brief
        ├── components/
        │   ├── TopNav.tsx                  # Search bar, Market Pulse strip, Settings trigger
        │   ├── NewsFeed.tsx                # Filterable feed + Refresh button
        │   ├── WatchlistPanel.tsx          # Live stock rates & auto-polling controls
        │   ├── StockAnalysisPanel.tsx      # Chart, fundamentals & Gemini AI analysis
        │   ├── StockChart.tsx              # Interactive timeframe price chart
        │   └── PreferencesDrawer.tsx       # Topics, markets, watchlist & refresh settings
        ├── lib/
        │   ├── gemini.ts                   # Google Gemini client & typed JSON prompts
        │   ├── market-data.ts              # Stock quote, search & historical fetchers
        │   ├── news-sources.ts             # Curated RSS parser & deduplicator
        │   └── preferences.ts              # Default config & localStorage/JSON helpers
        └── types/
            └── dashboard.ts                # Shared TypeScript interfaces
```

---

## 5. Phased Implementation Plan

### Phase 1: Project Scaffold & Minimal Editorial Theme
- Initialize Next.js (TypeScript + Tailwind CSS) inside `dashboard/`.
- Configure the custom beige/off-white (`#F7F5F0` / `#FFFDF9`), charcoal (`#181A1B`), and deep forest emerald (`#1F5E4B`) design tokens + editorial typography.
- Build the responsive dashboard shell, Market Pulse strip, and Preferences state (`localStorage` + JSON export/import).

### Phase 2: Live Stock Rates, Search & Interactive Charts
- Build `/api/stocks/search` and `/api/stocks/quote` (supporting US & `.NS`/`.BO` Indian equities + indices).
- Implement the global Stock Search bar with keyboard navigation, Watchlist live-rate cards with auto-refresh/manual refresh, and interactive timeframe charts + fundamentals grid.

### Phase 3: Financial News Aggregation & Gemini AI Analysis
- Build `/api/news` to pull and normalize curated financial RSS feeds, score/tag/summarize via **Google Gemini**, and wire up the **Refresh News** button (force-bypassing cache).
- Build `/api/stocks/analyze` to generate structured Gemini AI investment briefs (Bull/Bear/Catalysts/Valuation) from live stock metrics + recent company news.

### Phase 4: Preferences Polish & Cloud Deployment
- Connect Preferences directly to News filtering, Watchlist defaults, and Gemini summary depth.
- Add clean loading skeletons, error boundaries, and rate-limit fallbacks (so if a quote source briefly throttles, cached values display gracefully).
- Verify production build (`npm run build`), configure `.env.example` + deployment guide (`README.md`) for 1-click **Vercel** deployment (with `GEMINI_API_KEY` set in Vercel Environment Variables) so you can access your dashboard from anywhere.

---

## 6. Deployment & Security Checklist

1. **API Key Safety:** `GEMINI_API_KEY` is read strictly inside Next.js `/api/*` server routes (`process.env.GEMINI_API_KEY`), never prefixed with `NEXT_PUBLIC_`.
2. **Optional Access Protection:** Since the app will be accessible anywhere via URL, we can optionally add a lightweight **Dashboard Passcode / Middleware Pin** (1 environment variable `DASHBOARD_PIN`) so random visitors cannot burn your Gemini API quota.
3. **1-Click Deploy:** Push to a private GitHub repo -> Import in **Vercel** -> Add `GEMINI_API_KEY` -> Deploy.
