export type MarketRegion = "IN" | "US" | "GLOBAL";

export type InvestmentTopic =
  | "Equities"
  | "Macro & Rates"
  | "Tech & AI"
  | "Earnings"
  | "Banking & Finance"
  | "Commodities & Gold"
  | "ETFs & Mutual Funds"
  | "Crypto";

export type SummaryDepth = "concise" | "detailed";

export type QuoteRefreshInterval = 0 | 30 | 60 | 300;

export interface DashboardPreferences {
  markets: MarketRegion[];
  topics: InvestmentTopic[];
  watchlist: string[];
  pulseIndices: string[];
  newsLimit: number;
  summaryDepth: SummaryDepth;
  quoteRefreshSeconds: QuoteRefreshInterval;
  useAiNewsCuration: boolean;
}

export type NewsSentiment = "Bullish" | "Bearish" | "Neutral";

export interface FinancialNewsItem {
  id: string;
  title: string;
  source: string;
  url: string;
  publishedAt: string;
  region: MarketRegion;
  category: string;
  sentiment: NewsSentiment;
  aiSummary: string;
  investorTakeaway?: string;
  relevanceScore?: number;
  relatedTickers?: string[];
}

export interface NewsApiResponse {
  items: FinancialNewsItem[];
  fetchedAt: string;
  aiEnhanced: boolean;
  warning?: string;
  statusNote?: string;
  sourcesSummary?: string;
}

export interface StockSearchResult {
  symbol: string;
  shortname: string;
  longname?: string;
  exchange: string;
  quoteType: string;
}

export type ChartRange = "1D" | "5D" | "1M" | "6M" | "1Y" | "5Y";

export interface ChartPoint {
  time: string;
  label: string;
  close: number;
  volume?: number;
}

export interface StockQuote {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  price: number;
  previousClose: number;
  change: number;
  changePercent: number;
  dayHigh: number | null;
  dayLow: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  volume: number | null;
  avgVolume: number | null;
  marketCap: number | null;
  trailingPE: number | null;
  forwardPE: number | null;
  eps: number | null;
  dividendYield: number | null;
  beta: number | null;
  marketState: string;
  updatedAt: string;
}

export interface StockDetailResponse {
  quote: StockQuote;
  history: ChartPoint[];
  companyNews: {
    title: string;
    publisher: string;
    link: string;
    publishedAt: string;
  }[];
}

export interface StockAiAnalysis {
  symbol: string;
  generatedAt: string;
  stance: "Constructive" | "Balanced" | "Cautious";
  headlineThesis: string;
  businessSummary: string;
  bullCase: string[];
  bearCase: string[];
  valuationContext: string;
  catalystsToWatch: string[];
}

export type ThemeMode = "light" | "dark";

export interface NoteLink {
  url: string;
  label?: string;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  links: NoteLink[];
  imagePaths: string[];
  imageUrls: string[];
  tags: string[];
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
}
