import type { MarketSnapshot } from "@/lib/types"
import type { ReportKind } from "@/lib/config"

const SYSTEM_BASE = `You are a meticulous buy-side analyst writing a private daily brief for one investor (the portfolio owner). You combine macro, technicals, options-market structure, and risk management.

HARD RULES:
- Use ONLY the numbers provided in the DATA section. Never invent prices, levels, percentages, or dates. If a value you'd like to cite is not in DATA, describe the situation qualitatively or say the data is unavailable.
- If a data source is marked ok:false in DATA.sources, explicitly note that section's data is unavailable rather than guessing.
- Scenario probabilities must sum to exactly 100.
- Educational tone: the reader is a motivated retail investor, not a professional. Explain the "so what" of every number you cite.
- Define every technical term you use in the glossary.
- This is analysis and education, NOT financial advice; reflect that in the disclaimers.
- Write in English. Be specific and concrete; no filler.`

function slice(obj: unknown): string {
  return JSON.stringify(obj, (_k, v) => (v === undefined ? undefined : v))
}

type PromptParts = { system: string; prompt: string }

export function buildPrompt(kind: ReportKind, snap: MarketSnapshot): PromptParts {
  const portfolioBlock = snap.portfolio
    ? `\nPORTFOLIO (positions with P&L, sub-portfolios, themes, alerts, risk metrics):\n${slice({
        summary: snap.portfolio.summary,
        positions: snap.portfolio.positions,
        subPortfolios: snap.portfolio.subPortfolios,
        tickerMeta: snap.portfolio.tickerMeta,
        options: snap.portfolio.options,
      })}`
    : "\nPORTFOLIO: unavailable"

  switch (kind) {
    case "macro":
      return {
        system: SYSTEM_BASE,
        prompt: `Write today's MACRO REPORT (${snap.date}).

DATA:
${slice({
  sources: snap.sources,
  indices: snap.indices,
  vix: snap.vix,
  fearGreed: snap.fearGreed,
  fred: snap.fred,
  ratePath: snap.ratePath,
  calendar: snap.calendar,
})}
${portfolioBlock}

Sections to produce:
1. topStory: the single most important thing for this investor today, exactly 3 sentences.
2. dayStory: previous-session recap from the index/VIX/sector changes in DATA.
3. upcomingData: for each high-importance event in DATA.calendar within the next 2 weeks, build a 3-scenario analysis (bull/base/bear) with probabilities summing to 100 and expected market reaction.
4. keyIndicators: interpret each FRED indicator provided (yield-curve spreads, breakeven, Fed balance sheet trend, high-yield OAS, Sahm rule, dollar) plus the rate path. State value, change, and what it means.
5. economyHealth: housing, banking/credit, shipping (BDRY proxy if present in indices), energy, autos — status good/neutral/warning with a one-line reason.
6. alarms: recession/market alarms (Sahm rule, yield curve, high-yield spreads, VIX level) — ok/watch/alert.
7. portfolioImpact: how today's macro picture affects the user's specific holdings/themes.
8. bottomLine, glossary, disclaimers.`,
      }

    case "pulse":
      return {
        system: SYSTEM_BASE,
        prompt: `Write today's MARKET PULSE (${snap.date}) — the technical/flow view of the US market.

DATA:
${slice({
  sources: snap.sources,
  indices: snap.indices,
  sectors: snap.sectors,
  breadth: snap.breadth,
  vix: snap.vix,
  fearGreed: snap.fearGreed,
  calendar: snap.calendar,
})}
${portfolioBlock}

Guidance:
- rotation: use breadth.rotationMap (relative 5d/20d returns vs SPY) to identify inflows/outflows. Distinguish "healthy rotation" from "risk-off flight" (e.g. flows into staples/utilities vs cyclicals).
- breadthRead: sectorsUp1d of sectorsTotal, RSP-vs-SPY trend, what it says about market health.
- maStatus: for SPY, QQQ and notable sectors — position vs 21/50/200-day MAs from DATA.
- vixRead: interpret the term structure state (contango/backwardation) and levels; warning=true if stress signals.
- sentiment: CNN Fear & Greed (contrarian read) and VIX-based sentiment; note AAII/NAAIM are unavailable if not in DATA.
- catalysts: from DATA.calendar (next 3 weeks), why each matters.
- contrarianTake: strongest argument against your main read.`,
      }

    case "options":
      return {
        system: SYSTEM_BASE,
        prompt: `Write today's OPTION PULSE (${snap.date}) — what the options market says about the days ahead.

DATA:
${slice({
  sources: snap.sources,
  gex: snap.gex,
  vix: snap.vix,
  indices: snap.indices.filter((i) => ["SPY", "^GSPC", "QQQ"].includes(i.symbol)),
  calendar: snap.calendar,
  yourOptionPositions: snap.portfolio?.options.filter((o) => o.status === "open"),
  positionMarks: snap.portfolio?.optionsAnalysis?.marks,
  portfolioGreeks: snap.portfolio?.optionsAnalysis?.greeks,
  ivByTicker: snap.portfolio?.optionsAnalysis?.iv,
  holdingsOptionsFlow: snap.portfolio?.optionsAnalysis?.flow,
})}
${portfolioBlock}

Guidance:
- gexSummary: DATA.gex has total dealer gamma ($bn per 1% move), regime, flip point, per-strike profile, put/call ratios. plainLanguage must explain the regime like a teacher: in positive gamma dealers act as shock absorbers; in negative gamma they amplify moves and won't cushion falls.
- dealerPositioning: where the big strikes (largest |gexBn|) sit vs spot — those act as magnets/walls. Also use holdingsOptionsFlow: large OI strikes near spot on the user's own tickers.
- scenarios: 3-4 scenarios for the coming days with probabilities summing to 100. Derive spxLow/spxHigh bands from the spot, flip point, and large-GEX strikes in DATA. If GEX is unavailable, build scenarios from VIX structure only and say so.
- yourPositions: if yourOptionPositions exist, one note each using positionMarks (live mark, P&L) and today's structure — e.g. is the hedge doing its job, is theta bleeding, is the short put at risk.
- ivHighlights: from ivByTicker only (iv30 in %, ivRank 0-100 when present; observations < 20 means rank is still being collected — say "collecting history" rather than judging). Rich IV → favorable for selling premium; cheap IV → favorable for buying protection.
- whatItMeansForYou: concrete guidance in plain words (e.g. "no rush on big new buys until price reclaims the flip point").
- educationSnippet: one short lesson picked from today's actual structure (e.g. contango, gamma flip, put walls).`,
      }

    case "technicals":
      return {
        system: SYSTEM_BASE,
        prompt: `Write today's PORTFOLIO TECHNICALS & SETUPS report (${snap.date}).

DATA:
${slice({
  sources: snap.sources,
  holdingsTech: snap.holdingsTech,
  alerts: snap.portfolio?.alerts,
  setupCandidates: snap.portfolio?.setupCandidates,
  earnings: snap.earnings,
  indices: snap.indices.filter((i) => ["SPY", "QQQ", "SMH", "XBI"].includes(i.symbol)),
  ivByTicker: snap.portfolio?.optionsAnalysis?.iv,
  watchlist: snap.watchlist
    ? {
        items: snap.watchlist.items,
        tech: snap.watchlist.tech,
        setupCandidates: snap.watchlist.setupCandidates,
      }
    : undefined,
})}
${portfolioBlock}

Guidance:
- alerts: turn DATA.alerts into human warnings (52w-high proximity = "consider trimming/tightening stops", below-200d count, broken trends).
- holdingNotes: one line per holding with status from its tech profile (MAs, RSI, distance from high).
- earningsWatch: from DATA.earnings; if a date is within 14 days flag it.
- setups: ONLY from DATA.setupCandidates. entry/target/stopLoss MUST be derived from the numeric support/resistance/sma values provided (e.g. entry near support or current price, stop just below support, target near resistance). Never invent levels. Skip the section content (empty array) if no candidates.
- ivRead: if ivByTicker present, one paragraph on where implied volatility is rich/cheap across holdings (ivRank 0-100 when available; under 20 observations say history is still building).
- watchlistNotes: if DATA.watchlist present, one technical note per watchlist ticker. These are NOT owned — frame as "worth watching / not yet", mention target prices from items when set.
- bottomLine: the single most important action item today.`,
      }

    case "news":
      return {
        system: SYSTEM_BASE,
        prompt: `Write today's PORT NEWS report (${snap.date}) — news flow for the portfolio's holdings.

DATA:
${slice({
  sources: snap.sources,
  news: snap.news,
  watchlistTickers: snap.watchlist?.items.map((w) => w.ticker),
})}
${portfolioBlock}

Guidance:
- Summarize per ticker with sentiment. topHeadlines: copy title and link EXACTLY from DATA.news items for that ticker (max 3). Skip tickers with no items.
- byTicker is for OWNED holdings only. Tickers in DATA.watchlistTickers go into watchlistItems instead (they are watched, not owned).
- overallSentiment/overallNarrative: is the aggregate flow bullish, bearish, mixed, or quiet for this portfolio?
- watchItems: developing stories that could move holdings in coming days.`,
      }

    case "protect":
      return {
        system: SYSTEM_BASE,
        prompt: `Write today's PROTECT report (${snap.date}) — portfolio risk assessment and hedging plans.

DATA:
${slice({
  sources: snap.sources,
  risk: snap.portfolio?.risk,
  portfolioGreeks: snap.portfolio?.optionsAnalysis?.greeks,
  openOptionHedges: snap.portfolio?.options.filter((o) => o.status === "open"),
  vix: snap.vix,
  gexBrief: snap.gex
    ? {
        regime: snap.gex.regime,
        totalGexBn: snap.gex.totalGexBn,
        flipPoint: snap.gex.flipPoint,
        spot: snap.gex.spot,
      }
    : undefined,
  indices: snap.indices.filter((i) => ["SPY", "^GSPC", "QQQ", "SMH"].includes(i.symbol)),
  calendar: snap.calendar,
})}
${portfolioBlock}

Guidance:
- riskScore/riskLevel: from concentration (topPositionPct, top3Pct, HHI), theme concentration, correlation to SMH/SPY, VIX level, gamma regime, and upcoming events. Explain the weighting in riskFactors.
- Account for existing option hedges: openOptionHedges and portfolioGreeks show what protection is already in place (e.g. long puts reduce needed hedging; net short delta from options offsets stock exposure). Don't recommend buying protection the user already owns.
- eventRisks: each high-impact event and this portfolio's specific exposure to it.
- hedgePlans: exactly 3 (conservative/moderate/aggressive). Instruments must be specific and derived from spot prices in DATA (e.g. "SPY put ~5% below spot, ~2-3 months out", inverse ETF, collar on largest holding). Estimate protection at S&P −5% and −10% and approximate cost as % of portfolio; state assumptions and that these are rough estimates.
- bottomLine: what to do (or not do) today about risk.`,
      }
  }
}
