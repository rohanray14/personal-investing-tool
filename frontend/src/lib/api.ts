const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token =
    typeof window !== "undefined" ? localStorage.getItem("token") : null;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Request failed: ${res.status}`);
  }
  return res.json();
}

export const api = {
  // Auth
  register: (data: { email: string; name: string; password: string }) =>
    request<{ access_token: string }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  login: (data: { email: string; password: string }) =>
    request<{ access_token: string }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  me: () => request<{ id: string; email: string; name: string }>("/api/auth/me"),

  // Broker
  getSchwabConnectUrl: () => request<{ redirect_url: string }>("/api/broker/schwab/connect"),
  getBrokerConnections: () => request<BrokerConnection[]>("/api/broker/connections"),
  disconnectBroker: (id: string) =>
    request<{ status: string }>(`/api/broker/connections/${id}`, { method: "DELETE" }),

  // SnapTrade
  getSnapTradeBrokerages: () => request<SnapTradeBrokerage[]>("/api/snaptrade/supported-brokerages"),
  getSnapTradeConnectUrl: (brokerage?: string) =>
    request<{ redirect_url: string }>("/api/snaptrade/connect", {
      method: "POST",
      body: JSON.stringify({ brokerage: brokerage || null }),
    }),
  confirmSnapTradeConnection: () =>
    request<{ status: string; broker: string; connection_id: string }>("/api/snaptrade/callback", {
      method: "POST",
    }),
  getSnapTradeAccounts: () => request<SnapTradeAccount[]>("/api/snaptrade/accounts"),
  disconnectSnapTrade: () =>
    request<{ status: string }>("/api/snaptrade/disconnect", { method: "DELETE" }),

  // Accounts
  getAccounts: () => request<AccountSummary>("/api/accounts/"),
  syncAccounts: () =>
    request<{ status: string }>("/api/accounts/sync", { method: "POST" }),

  // Holdings
  getHoldings: (accountId?: string) =>
    request<Holding[]>(
      `/api/holdings/${accountId ? `?account_id=${accountId}` : ""}`
    ),

  // Portfolio
  getPortfolioSummary: () => request<PortfolioSummary>("/api/portfolio/summary"),
  getDrift: () => request<DriftReport>("/api/portfolio/drift"),
  getRebalanceSuggestions: () => request<RebalanceSuggestion[]>("/api/portfolio/rebalance-suggestions"),

  // Performance
  getPerformanceReport: () => request<PerformanceReport>("/api/performance/report"),
  getDividends: () => request<DividendSummary[]>("/api/performance/dividends"),
  getHealthScore: () => request<HealthScore>("/api/performance/health-score"),

  // Consolidation
  getConsolidatedPositions: () => request<ConsolidatedPosition[]>("/api/consolidation/positions"),
  getOverlaps: () => request<OverlapItem[]>("/api/consolidation/overlaps"),
  getFees: () => request<FeeAnalysis>("/api/consolidation/fees"),

  // Risk Profile
  getRiskProfile: () => request<RiskProfile>("/api/risk-profile/"),
  createRiskProfile: (data: RiskProfileCreate) =>
    request<RiskProfile>("/api/risk-profile/", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  getTargetAllocation: () =>
    request<TargetAllocation>("/api/risk-profile/target-allocation"),
  updateTargetAllocation: (data: Partial<TargetAllocation>) =>
    request<TargetAllocation>("/api/risk-profile/target-allocation", {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  // Automation
  getAutomationSettings: () => request<AutomationSetting[]>("/api/automation/"),
  setAutomationSetting: (data: { ticker: string; automation_level: string; sell_pct_at_resistance?: number }) =>
    request<AutomationSetting>("/api/automation/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  // Watchlist
  getWatchlist: () => request<WatchlistItem[]>("/api/watchlist/"),
  addToWatchlist: (data: { ticker: string; target_buy_price?: number; notes?: string }) =>
    request<WatchlistItem>("/api/watchlist/", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  removeFromWatchlist: (id: string) =>
    request<{ deleted: boolean }>(`/api/watchlist/${id}`, { method: "DELETE" }),

  // Alerts
  getAlerts: () => request<Alert[]>("/api/alerts/"),
  createAlert: (data: { ticker: string; alert_type: string; condition: object }) =>
    request<Alert>("/api/alerts/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  // Orders
  getOrders: () => request<Order[]>("/api/orders/"),
  createOrder: (data: OrderCreate) =>
    request<Order>("/api/orders/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  // Zones
  getZones: (ticker?: string) =>
    request<ZoneData[]>(`/api/zones/${ticker ? `?ticker=${ticker}` : ""}`),
  checkZones: (ticker: string, price: number) =>
    request<ZoneCheck>(`/api/zones/check/${ticker}?price=${price}`),

  // Tax
  getLTCGCountdowns: () => request<LTCGCountdown[]>("/api/tax/ltcg-countdown"),
  getTaxLossCandidates: () => request<TaxLossCandidate[]>("/api/tax/tax-loss-candidates"),
  previewTaxImpact: (data: { ticker: string; quantity: number; current_price: number }) =>
    request<TaxImpactPreview>("/api/tax/tax-impact-preview", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  optimizeSell: (data: { ticker: string; quantity: number; current_price: number; strategy: string }) =>
    request<SellOptimization>("/api/tax/optimize-sell", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  checkWashSale: (ticker: string) =>
    request<WashSaleCheck>(`/api/tax/wash-sale-check/${ticker}`),

  // Simulator
  simulate: (trades: SimulatedTrade[]) =>
    request<SimulationResult>("/api/simulator/simulate", {
      method: "POST",
      body: JSON.stringify({ trades }),
    }),

  // News
  getNews: (ticker?: string) =>
    request<NewsArticle[]>(`/api/news/${ticker ? `?ticker=${ticker}` : ""}`),

  // Search
  searchStocks: (q: string) => request<SearchResult[]>(`/api/search/?q=${encodeURIComponent(q)}`),
};

// Types
export interface BrokerConnection {
  id: string;
  broker: string;
  status: string;
  can_trade: boolean;
  created_at: string;
}

export interface AccountSummary {
  total_accounts: number;
  total_value: number;
  total_cash: number;
  accounts: Account[];
}

export interface Account {
  id: string;
  broker_account_id: string;
  account_type: string;
  account_name: string | null;
  cash_balance: number;
  total_value: number;
  can_trade: boolean;
  last_synced_at: string | null;
}

export interface Holding {
  id: string;
  account_id: string;
  ticker: string;
  quantity: number;
  avg_cost_basis: number;
  current_price: number;
  market_value: number;
  unrealized_gain: number;
  unrealized_gain_pct: number;
  style: string | null;
  market_cap: string | null;
  sector: string | null;
}

export interface PortfolioSummary {
  total_market_value: number;
  total_unrealized_gain: number;
  total_unrealized_gain_pct: number;
  holdings_count: number;
  style_breakdown: Record<string, number>;
  cap_breakdown: Record<string, number>;
  sector_breakdown: Record<string, number>;
}

export interface DriftItem {
  dimension: string;
  category: string;
  target_pct: number;
  actual_pct: number;
  drift_pct: number;
  is_over: boolean;
}

export interface DriftReport {
  total_market_value: number;
  max_drift: number;
  needs_rebalance: boolean;
  items: DriftItem[];
}

export interface RebalanceSuggestion {
  ticker: string;
  action: string;
  reason: string;
  current_value: number;
  suggested_change: number;
  dimension: string;
  category: string;
  account_name: string;
  account_type: string;
  account_id: string;
  is_tax_advantaged: boolean;
  estimated_tax: number;
  tax_strategy: string;
  lots_to_sell: {
    lot_id: string;
    acquired_date: string;
    quantity: number;
    cost_basis_per_share: number;
    proceeds: number;
    gain_loss: number;
    is_long_term: boolean;
    tax_impact: number;
  }[];
  wash_sale_warning: string;
}

export interface PerformanceReport {
  total_market_value: number;
  total_cost_basis: number;
  total_unrealized_gain: number;
  total_unrealized_gain_pct: number;
  total_cash: number;
  total_portfolio_value: number;
  holdings: HoldingPerformance[];
  top_gainers: HoldingPerformance[];
  top_losers: HoldingPerformance[];
  dividend_income: number;
}

export interface HoldingPerformance {
  ticker: string;
  quantity: number;
  avg_cost_basis: number;
  current_price: number;
  market_value: number;
  total_cost: number;
  unrealized_gain: number;
  unrealized_gain_pct: number;
  weight_pct: number;
  style: string | null;
  market_cap: string | null;
  sector: string | null;
}

export interface DividendSummary {
  ticker: string;
  total_dividends: number;
  payment_count: number;
}

export interface HealthScore {
  overall_score: number;
  diversification_score: number;
  drift_score: number;
  concentration_score: number;
  overlap_score: number;
  details: { check: string; score: number; note: string }[];
}

export interface ConsolidatedPosition {
  ticker: string;
  total_quantity: number;
  total_market_value: number;
  avg_cost_basis: number;
  unrealized_gain: number;
  unrealized_gain_pct: number;
  accounts: { account_id: string; account_type: string; account_name: string | null; quantity: number; market_value: number }[];
  style: string | null;
  market_cap: string | null;
  sector: string | null;
  weight_pct: number;
}

export interface OverlapItem {
  ticker: string;
  account_count: number;
  accounts: { account_id: string; account_type: string; quantity: number; market_value: number }[];
  total_market_value: number;
  suggestion: string;
}

export interface FeeAnalysis {
  total_estimated_annual_fees: number;
  accounts: { account_id: string; account_type: string; account_name: string | null; total_value: number; estimated_fee_rate: number; estimated_annual_fee: number }[];
}

export interface RiskProfile {
  id: string;
  investment_horizon: string;
  risk_tolerance: string;
  income_stability: string;
  loss_reaction: string;
  experience_level: string;
  computed_score: number | null;
}

export interface RiskProfileCreate {
  investment_horizon: string;
  risk_tolerance: string;
  income_stability: string;
  loss_reaction: string;
  experience_level: string;
}

export interface TargetAllocation {
  style_growth: number;
  style_value: number;
  style_hybrid: number;
  cap_large: number;
  cap_mid: number;
  cap_small: number;
  sectors: Record<string, number>;
  is_custom: boolean;
}

export interface AutomationSetting {
  id: string;
  ticker: string;
  automation_level: string;
  sell_pct_at_resistance: number;
}

export interface WatchlistItem {
  id: string;
  ticker: string;
  target_buy_price: number | null;
  notes: string | null;
  tags: string[];
  created_at: string;
}

export interface Alert {
  id: string;
  ticker: string;
  alert_type: string;
  condition: Record<string, unknown>;
  is_active: boolean;
  is_triggered: boolean;
  triggered_at: string | null;
  created_at: string;
}

export interface Order {
  id: string;
  account_id: string;
  ticker: string;
  side: string;
  order_type: string;
  quantity: number;
  limit_price: number | null;
  stop_price: number | null;
  filled_quantity: number;
  filled_price: number | null;
  status: string;
  automation_level: string;
  submitted_at: string | null;
  filled_at: string | null;
  created_at: string;
}

export interface OrderCreate {
  account_id: string;
  ticker: string;
  side: string;
  order_type?: string;
  quantity: number;
  limit_price?: number;
  stop_price?: number;
}

export interface ZoneData {
  id: string;
  ticker: string;
  zone_type: string;
  price_low: number;
  price_high: number;
  strength: number;
  last_tested_at: string | null;
}

export interface ZoneCheck {
  ticker: string;
  current_price: number;
  nearest_support: { price_low: number; price_high: number; strength: number } | null;
  nearest_resistance: { price_low: number; price_high: number; strength: number } | null;
  in_zone: string | null;
  distance_to_support_pct: number | null;
  distance_to_resistance_pct: number | null;
}

export interface LTCGCountdown {
  ticker: string;
  lot_id: string;
  acquired_date: string;
  days_held: number;
  days_until_long_term: number;
  is_long_term: boolean;
  unrealized_gain: number;
  quantity: number;
  cost_basis_per_share: number;
}

export interface TaxLossCandidate {
  ticker: string;
  holding_id: string;
  unrealized_loss: number;
  market_value: number;
  cost_basis: number;
  is_long_term: boolean;
  has_wash_sale_risk: boolean;
  wash_sale_window_end: string | null;
}

export interface TaxImpactPreview {
  ticker: string;
  quantity_to_sell: number;
  proceeds: number;
  cost_basis: number;
  gain_loss: number;
  is_long_term: boolean;
  estimated_tax: number;
  effective_rate: number;
}

export interface SellOptimization {
  strategy: string;
  lots: { lot_id: string; acquired_date: string; quantity: number; cost_basis_per_share: number; total_cost: number; is_long_term: boolean }[];
  total_proceeds: number;
  total_cost_basis: number;
  total_gain_loss: number;
  estimated_tax: number;
}

export interface WashSaleCheck {
  ticker: string;
  has_wash_sale_risk?: boolean;
  sold_date?: string;
  loss_amount?: number;
  window_end?: string;
  days_remaining?: number;
}

export interface SimulatedTrade {
  ticker: string;
  action: string;
  quantity: number;
  price: number;
}

export interface SimulationResult {
  before: { total_market_value: number; style: Record<string, number>; cap: Record<string, number>; sector: Record<string, number> };
  after: { total_market_value: number; style: Record<string, number>; cap: Record<string, number>; sector: Record<string, number> };
  trades: { ticker: string; action: string; quantity: number; price: number; value: number }[];
  drift_before: number;
  drift_after: number;
  improvement: boolean;
}

export interface NewsArticle {
  id: string;
  title: string;
  summary: string | null;
  url: string;
  source: string | null;
  tickers: string[];
  sentiment: string | null;
  published_at: string;
}

export interface SearchResult {
  ticker: string;
  name: string;
  sector: string | null;
  market_cap: string | null;
  style: string | null;
  is_held: boolean;
}

export interface SnapTradeBrokerage {
  id: string;
  name: string;
  slug: string;
  enabled: boolean;
  maintenance_mode: boolean;
  allows_trading: boolean;
}

export interface SnapTradeAccount {
  id: string;
  brokerage: string;
  name: string;
  type: string;
  number: string;
}
