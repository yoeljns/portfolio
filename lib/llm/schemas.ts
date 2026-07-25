import { z } from "zod"

const glossary = z
  .array(z.object({ term: z.string(), definition: z.string() }))
  .describe("Every technical term used in this report, defined for a beginner")

const disclaimers = z.array(z.string())

const pct = z.number().min(0).max(100)

// ---------- Macro Report ----------

export const macroSchema = z.object({
  topStory: z
    .string()
    .describe("Today's single most important market story in exactly 3 sentences"),
  dayStory: z
    .string()
    .describe("Narrative recap of the previous trading day: what moved, why, what it signals"),
  upcomingData: z.array(
    z.object({
      event: z.string(),
      date: z.string(),
      consensus: z.string().optional().describe("What's expected, if inferable from data"),
      scenarios: z
        .array(
          z.object({
            case: z.string().describe("e.g. 'Cooler than expected: core CPI below 0.2% m/m'"),
            probabilityPct: pct,
            marketReaction: z.string(),
          }),
        )
        .length(3)
        .describe("Bull / base / bear scenarios; probabilities must sum to 100"),
    }),
  ),
  keyIndicators: z.array(
    z.object({
      name: z.string(),
      value: z.string(),
      change: z.string().optional(),
      interpretation: z.string(),
    }),
  ),
  economyHealth: z.array(
    z.object({
      area: z.string().describe("housing, banking, shipping, energy, autos, credit"),
      status: z.enum(["good", "neutral", "warning"]),
      note: z.string(),
    }),
  ),
  alarms: z.array(
    z.object({
      name: z.string().describe("e.g. Sahm rule, high-yield spreads, VIX, yield curve"),
      level: z.enum(["ok", "watch", "alert"]),
      note: z.string(),
    }),
  ),
  portfolioImpact: z.array(
    z.object({
      target: z.string().describe("A holding ticker or theme in the user's portfolio"),
      impact: z.enum(["positive", "negative", "neutral", "mixed"]),
      note: z.string(),
    }),
  ),
  bottomLine: z.string().describe("The macro read in 2-3 plain sentences"),
  glossary,
  disclaimers,
})

// ---------- Market Pulse ----------

export const pulseSchema = z.object({
  headline: z.string(),
  marketState: z.string().describe("Overall technical state of the market"),
  rotation: z.object({
    narrative: z.string().describe("Where money is rotating and what it means"),
    inflows: z.array(z.string()).describe("Sectors/ETFs seeing relative strength"),
    outflows: z.array(z.string()).describe("Sectors/ETFs seeing relative weakness"),
  }),
  breadthRead: z.string().describe("Breadth interpretation: sectors up, RSP vs SPY"),
  maStatus: z.array(
    z.object({
      symbol: z.string(),
      note: z.string().describe("Position vs 21/50/200-day averages and what it implies"),
    }),
  ),
  vixRead: z.object({
    narrative: z.string(),
    warning: z.boolean().describe("True if term structure or level warrants caution"),
  }),
  sentiment: z.array(
    z.object({
      name: z.string(),
      value: z.string(),
      read: z.string().describe("Contrarian or confirming interpretation"),
    }),
  ),
  catalysts: z.array(
    z.object({ date: z.string(), event: z.string(), whyItMatters: z.string() }),
  ),
  contrarianTake: z.string().describe("The strongest argument against the main read"),
  bottomLine: z.string(),
  glossary,
  disclaimers,
})

// ---------- Option Pulse ----------

export const optionsSchema = z.object({
  headline: z.string(),
  gexSummary: z.object({
    regime: z.enum(["positive", "negative", "unknown"]),
    plainLanguage: z
      .string()
      .describe("What the gamma regime means in beginner terms, e.g. whether dealers cushion or amplify moves"),
    detail: z.string().describe("Technical detail: total GEX, flip point vs spot, key strikes"),
  }),
  dealerPositioning: z.string(),
  putCallRead: z.string().optional(),
  scenarios: z
    .array(
      z.object({
        name: z.string(),
        probabilityPct: pct,
        spxLow: z.number().optional(),
        spxHigh: z.number().optional(),
        trigger: z.string(),
        implication: z.string(),
      }),
    )
    .min(3)
    .max(4)
    .describe("Day/week scenario tree; probabilities must sum to 100"),
  whatItMeansForYou: z
    .string()
    .describe("Actionable read for the portfolio owner, e.g. 'hold off on new large buys until X'"),
  yourPositions: z
    .array(
      z.object({
        position: z.string().describe("e.g. 'NVDA 150P Sep (long, hedge)'"),
        note: z.string().describe("How today's options structure affects this position"),
      }),
    )
    .optional()
    .describe("One note per OPEN option position in the portfolio, if any exist"),
  ivHighlights: z
    .array(
      z.object({
        ticker: z.string(),
        note: z.string().describe("IV level/rank read: rich or cheap premium, and what to do with it"),
      }),
    )
    .optional()
    .describe("Notable implied-volatility situations among holdings, from DATA IV values only"),
  educationSnippet: z.object({
    title: z.string(),
    body: z.string().describe("A short daily options lesson tied to today's structure"),
  }),
  glossary,
  disclaimers,
})

// ---------- Technicals & Setups ----------

export const technicalsSchema = z.object({
  headline: z.string(),
  alerts: z.array(
    z.object({
      type: z.string().describe("e.g. '52-week high proximity', 'below 200-day', 'trend broken'"),
      tickers: z.array(z.string()),
      note: z.string(),
    }),
  ),
  holdingNotes: z.array(
    z.object({
      ticker: z.string(),
      status: z.enum(["strong", "neutral", "weak", "broken"]),
      note: z.string(),
    }),
  ),
  earningsWatch: z.array(
    z.object({ ticker: z.string(), date: z.string().optional(), note: z.string() }),
  ),
  setups: z
    .array(
      z.object({
        ticker: z.string(),
        thesis: z.string(),
        entry: z.number().describe("Entry level derived from support data provided"),
        target: z.number().describe("Target derived from resistance data provided"),
        stopLoss: z.number(),
        riskRewardNote: z.string(),
      }),
    )
    .max(5)
    .describe("Only the strongest technical setups among current holdings"),
  ivRead: z
    .string()
    .optional()
    .describe("Implied-volatility read across holdings when IV data is present"),
  watchlistNotes: z
    .array(
      z.object({
        ticker: z.string(),
        status: z.enum(["strong", "neutral", "weak", "broken"]),
        note: z.string(),
      }),
    )
    .optional()
    .describe("Technical notes for WATCHLIST tickers (not owned) when provided"),
  bottomLine: z.string(),
  glossary,
  disclaimers,
})

// ---------- Port News ----------

export const newsSchema = z.object({
  headline: z.string(),
  overallSentiment: z.enum(["bullish", "bearish", "mixed", "quiet"]),
  overallNarrative: z.string().describe("What the day's news flow says about the portfolio"),
  byTicker: z.array(
    z.object({
      ticker: z.string(),
      sentiment: z.enum(["bullish", "bearish", "mixed", "quiet"]),
      summary: z.string(),
      topHeadlines: z
        .array(z.object({ title: z.string(), link: z.string() }))
        .max(3)
        .describe("Copy title and link EXACTLY from the provided news items"),
    }),
  ),
  watchItems: z.array(z.string()).describe("Developing stories to monitor"),
  watchlistItems: z
    .array(
      z.object({
        ticker: z.string(),
        sentiment: z.enum(["bullish", "bearish", "mixed", "quiet"]),
        summary: z.string(),
      }),
    )
    .optional()
    .describe("News summaries for WATCHLIST tickers (not owned) when provided"),
  glossary,
  disclaimers,
})

// ---------- Protect ----------

export const protectSchema = z.object({
  headline: z.string(),
  riskScore: z.number().min(0).max(100),
  riskLevel: z.enum(["low", "moderate", "elevated", "high"]),
  riskFactors: z.array(
    z.object({
      factor: z.string(),
      severity: z.enum(["low", "medium", "high"]),
      note: z.string(),
    }),
  ),
  eventRisks: z.array(
    z.object({ date: z.string(), event: z.string(), exposure: z.string() }),
  ),
  hedgePlans: z
    .array(
      z.object({
        level: z.enum(["conservative", "moderate", "aggressive"]),
        summary: z.string(),
        instruments: z.array(
          z.object({
            instrument: z
              .string()
              .describe("Specific instrument with strike/expiry derived from spot data, e.g. 'SPY Sep 2026 5% OTM put'"),
            action: z.string(),
            sizing: z.string(),
            rationale: z.string(),
          }),
        ),
        estProtectionAtMinus5Pct: z.string(),
        estProtectionAtMinus10Pct: z.string(),
        estCostPct: z.string().describe("Approximate cost as % of portfolio"),
      }),
    )
    .length(3),
  bottomLine: z.string(),
  glossary,
  disclaimers,
})

export const reportSchemas = {
  macro: macroSchema,
  pulse: pulseSchema,
  options: optionsSchema,
  technicals: technicalsSchema,
  news: newsSchema,
  protect: protectSchema,
} as const

export type MacroReport = z.infer<typeof macroSchema>
export type PulseReport = z.infer<typeof pulseSchema>
export type OptionsReport = z.infer<typeof optionsSchema>
export type TechnicalsReport = z.infer<typeof technicalsSchema>
export type NewsReport = z.infer<typeof newsSchema>
export type ProtectReport = z.infer<typeof protectSchema>
