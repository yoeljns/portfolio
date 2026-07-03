export const MODEL_ID = process.env.MODEL_ID ?? "claude-sonnet-5"

export const APP_NAME = "Invest Intel"

/** The 11 GICS sector SPDR ETFs + extras used for rotation/breadth analysis. */
export const SECTOR_ETFS: { ticker: string; sector: string }[] = [
  { ticker: "XLK", sector: "Technology" },
  { ticker: "XLY", sector: "Consumer Discretionary" },
  { ticker: "XLP", sector: "Consumer Staples" },
  { ticker: "XLE", sector: "Energy" },
  { ticker: "XLF", sector: "Financials" },
  { ticker: "XLV", sector: "Health Care" },
  { ticker: "XLI", sector: "Industrials" },
  { ticker: "XLB", sector: "Materials" },
  { ticker: "XLRE", sector: "Real Estate" },
  { ticker: "XLU", sector: "Utilities" },
  { ticker: "XLC", sector: "Communication Services" },
]

export const EXTRA_ETFS = ["XBI", "SMH", "RSP", "SPY", "QQQ"]

export const REPORT_KINDS = [
  "macro",
  "pulse",
  "options",
  "technicals",
  "news",
  "protect",
] as const

export type ReportKind = (typeof REPORT_KINDS)[number]

export const REPORT_LABELS: Record<ReportKind, string> = {
  macro: "Macro Report",
  pulse: "Market Pulse",
  options: "Option Pulse",
  technicals: "Technicals & Setups",
  news: "Port News",
  protect: "Protect",
}

/** Report date in America/New_York (the market's calendar day). */
export function reportDate(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
  }).format(d)
}
