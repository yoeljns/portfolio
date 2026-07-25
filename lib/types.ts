import { z } from "zod"

// ---------- Shared primitives ----------

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD")
  .refine((s) => {
    const [, m, d] = s.split("-").map(Number)
    return m >= 1 && m <= 12 && d >= 1 && d <= 31
  }, "invalid calendar date")

export const tickerSchema = z.string().regex(/^[A-Za-z.^=-]{1,10}$/, "invalid ticker")

// ---------- Portfolio ----------

export const subPortfolioSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
})
export type SubPortfolio = z.infer<typeof subPortfolioSchema>

export const tradeSchema = z.object({
  id: z.string(),
  ticker: tickerSchema,
  subPortfolioId: z.string(),
  side: z.enum(["buy", "sell"]),
  quantity: z.number().positive(),
  price: z.number().nonnegative(),
  date: isoDateSchema,
  note: z.string().optional(),
})
export type Trade = z.infer<typeof tradeSchema>

export const optionPositionSchema = z.object({
  id: z.string(),
  underlying: tickerSchema,
  type: z.enum(["call", "put"]),
  side: z.enum(["long", "short"]),
  strike: z.number().positive(),
  expiry: isoDateSchema,
  contracts: z.number().int().positive(),
  premium: z.number().nonnegative(), // per share, paid (long) or received (short)
  openDate: isoDateSchema,
  status: z.enum(["open", "closed"]),
  closePremium: z.number().optional(),
  closeDate: isoDateSchema.optional(),
  note: z.string().optional(),
  // v2 (all optional for back-compat)
  strategyId: z.string().optional(), // groups legs of a multi-leg strategy
  strategyLabel: z.string().optional(), // e.g. "NVDA Sep collar"
  subPortfolioId: z.string().optional(), // collateral/assignment book
  rolledToId: z.string().optional(), // links a closed leg to its roll
  assignedTradeId: z.string().optional(), // stock trade created by assignment
})
export type OptionPosition = z.infer<typeof optionPositionSchema>

export const tickerMetaSchema = z.object({
  name: z.string().optional(),
  theme: z.string().optional(), // e.g. "AI", "Semis", "Space"
})
export type TickerMeta = z.infer<typeof tickerMetaSchema>

export const portfolioDataSchema = z.object({
  subPortfolios: z.array(subPortfolioSchema),
  tickerMeta: z.record(tickerMetaSchema).default({}),
  options: z.array(optionPositionSchema).default([]),
})
export type PortfolioData = z.infer<typeof portfolioDataSchema>

export const tradesFileSchema = z.array(tradeSchema)

// Derived (computed, never stored)
export type Position = {
  ticker: string
  subPortfolioId: string
  quantity: number
  avgCost: number // FIFO average of remaining lots
  costBasis: number
  realizedPnl: number
  // enriched with quotes:
  last?: number
  marketValue?: number
  unrealizedPnl?: number
  unrealizedPnlPct?: number
  dayChangePct?: number
}

export type PortfolioSummary = {
  totalValue: number
  totalCost: number
  totalUnrealized: number
  totalRealized: number
  dayChangePct?: number
  bySubPortfolio: {
    id: string
    name: string
    value: number
    unrealized: number
    realized: number
  }[]
  // v2 options additions (stocks-only fields above stay untouched)
  optionsRealized?: number
  optionsUnrealizedMark?: number
  optionsPremiumCollectedYtd?: number
}

// ---------- Watchlist / settings (v2) ----------

export const watchlistItemSchema = z.object({
  ticker: tickerSchema,
  note: z.string().optional(),
  targetPrice: z.number().positive().optional(),
  addedAt: z.string(),
})
export type WatchlistItem = z.infer<typeof watchlistItemSchema>
export const watchlistFileSchema = z.array(watchlistItemSchema).max(30)

export const appSettingsSchema = z.object({
  emailDigest: z.boolean().optional(),
})
export type AppSettings = z.infer<typeof appSettingsSchema>

// ---------- Quotes ----------

export type Quote = {
  symbol: string
  price: number
  prevClose?: number
  changePct?: number
  currency?: string
  asOf: string
  watchlist?: boolean // v2: ticker is watched, not held
}

// ---------- Options analysis (v2) ----------

export type OptionMark = {
  positionId: string
  method: "mid" | "intrinsic"
  mid?: number // per-share mid price of the contract
  bid?: number
  ask?: number
  currentValue?: number // signed position value in $
  pnl?: number
  pnlPct?: number
  delta?: number
  gamma?: number
  theta?: number
  vega?: number
  iv?: number
}

export type PortfolioGreeks = {
  netDeltaDollars: number
  thetaPerDay: number
  vegaDollars: number
  netGamma: number
  positionsMarked: number
  positionsTotal: number
}

export type OptionsIncome = {
  byMonth: { month: string; premiumCollected: number }[]
  ytdCollected: number
  openShortCollateral: number
  annualizedYieldPct?: number
}

export type TickerIv = {
  ticker: string
  iv30?: number
  iv30ChangePct?: number
  ivRank?: number // 0-100, only when enough history
  observations: number
}

export type TickerOptionsFlow = {
  ticker: string
  spot: number
  putCallOiRatio?: number
  topOiStrikes: { strike: number; type: "call" | "put"; oi: number; pctFromSpot: number }[]
}

export type OptionsAnalysis = {
  marks: OptionMark[]
  greeks?: PortfolioGreeks
  income?: OptionsIncome
  iv?: TickerIv[]
  flow?: TickerOptionsFlow[]
}

// ---------- Market snapshot (assembled daily; feeds indicators + LLM) ----------

export type SourceHealth = Record<
  string,
  { ok: boolean; error?: string; asOf?: string }
>

export type SeriesPoint = { date: string; value: number }

export type TickerHistory = {
  symbol: string
  closes: number[]
  dates: string[]
  last: number
  prevClose?: number
}

export type TickerTech = {
  symbol: string
  last: number
  changePct1d?: number
  sma21?: number
  sma50?: number
  sma200?: number
  rsi14?: number
  pctFrom52wHigh?: number
  above200d?: boolean
  above50d?: boolean
  above21d?: boolean
  trendBroken?: boolean
  ret5d?: number
  ret20d?: number
}

export type GexProfile = {
  spot: number
  totalGexBn: number // $bn per 1% move
  flipPoint?: number
  regime: "positive" | "negative"
  byStrike: { strike: number; gexBn: number }[]
  putCallOiRatio?: number
  putCallVolumeRatio?: number
  expiriesUsed: string[]
  source: string
  asOf: string
}

export type VixTermStructure = {
  vix9d?: number
  vix?: number
  vix3m?: number
  ratio9dSpot?: number
  ratioSpot3m?: number
  state: "contango" | "backwardation" | "mixed" | "unknown"
}

export type TechAlerts = {
  near52wHigh: string[]
  below200d: string[]
  below50d: string[]
  trendBroken: string[]
  strongest: string[]
  weakest: string[]
}

export type SetupCandidate = {
  ticker: string
  score: number
  last: number
  support?: number
  resistance?: number
  sma50?: number
  sma200?: number
  rsi14?: number
  pctFrom52wHigh?: number
  ret20d?: number
}

export type RiskMetrics = {
  topPositionPct?: number
  top3Pct?: number
  hhi?: number
  themeWeights: { theme: string; pct: number }[]
  avgCorrelationToSMH?: number
  avgCorrelationToSPY?: number
  upcomingHighImpactEvents: EconEvent[]
}

export type BreadthSummary = {
  sectorsUp1d: number
  sectorsTotal: number
  strongestSectors5d: { sector: string; ticker: string; relRet5d: number }[]
  weakestSectors5d: { sector: string; ticker: string; relRet5d: number }[]
  rotationMap: {
    sector: string
    ticker: string
    ret1d?: number
    relRet5d?: number
    relRet20d?: number
  }[]
  rspVsSpy?: {
    ratioTrend: "improving" | "deteriorating" | "flat"
    rspRet20d?: number
    spyRet20d?: number
  }
}

export type NewsItem = {
  ticker: string
  title: string
  link: string
  pubDate?: string
  source?: string
}

export type EconEvent = {
  date: string
  event: string
  importance: "high" | "medium"
  note?: string
}

export type MarketSnapshot = {
  date: string
  generatedAt: string
  sources: SourceHealth
  indices: TickerTech[] // SPY, QQQ, RSP, ^GSPC ...
  sectors: (TickerTech & { sector: string })[]
  vix: VixTermStructure
  fearGreed?: {
    score: number
    rating: string
    prevClose?: number
    oneWeekAgo?: number
    oneMonthAgo?: number
  }
  fred: Record<string, { value: number; date: string; series: string; change?: number }>
  ratePath?: {
    impliedRate?: number
    effr?: number
    impliedCutsBps?: number
    note: string
  }
  gex?: GexProfile
  holdingsTech: TickerTech[]
  breadth?: BreadthSummary
  news: NewsItem[]
  earnings: { ticker: string; date?: string; note?: string }[]
  calendar: EconEvent[]
  portfolio?: {
    positions: Position[]
    summary: PortfolioSummary
    alerts: TechAlerts
    setupCandidates: SetupCandidate[]
    risk: RiskMetrics
    options: OptionPosition[]
    subPortfolios: SubPortfolio[]
    tickerMeta: Record<string, TickerMeta>
    optionsAnalysis?: OptionsAnalysis // v2
  }
  watchlist?: {
    items: WatchlistItem[]
    tech: TickerTech[]
    setupCandidates: SetupCandidate[]
  }
}

// ---------- Reports ----------

export type ReportEnvelope<T = unknown> = {
  kind: string
  date: string
  generatedAt: string
  model: string
  data: T
  sourceHealth?: SourceHealth
}

export type ReportStatus = {
  date: string
  startedAt?: string
  updatedAt?: string
  steps: Record<string, "pending" | "running" | "done" | `error:${string}` | string>
}
