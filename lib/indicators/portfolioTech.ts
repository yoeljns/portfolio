import type {
  TickerHistory,
  TickerTech,
  TechAlerts,
  SetupCandidate,
} from "@/lib/types"
import { computeTech, sma } from "./series"

/** Composite strength: above MAs, healthy RSI, near highs, positive momentum. */
function strengthScore(t: TickerTech): number {
  let score = 0
  if (t.above21d) score += 1
  if (t.above50d) score += 2
  if (t.above200d) score += 2
  if (t.rsi14 != null && t.rsi14 >= 50 && t.rsi14 <= 72) score += 2
  if (t.rsi14 != null && t.rsi14 > 80) score -= 1
  if (t.pctFrom52wHigh != null && t.pctFrom52wHigh > -5) score += 2
  if (t.ret20d != null && t.ret20d > 0) score += 1
  if (t.trendBroken) score -= 3
  return score
}

function recentSwingLow(closes: number[], lookback = 20): number | undefined {
  if (closes.length < lookback) return undefined
  return Math.min(...closes.slice(-lookback))
}

export function computePortfolioTech(histories: Map<string, TickerHistory>): {
  tech: TickerTech[]
  alerts: TechAlerts
  setupCandidates: SetupCandidate[]
} {
  const tech: TickerTech[] = []
  const scored: { t: TickerTech; score: number; h: TickerHistory }[] = []

  for (const h of histories.values()) {
    const t = computeTech(h)
    tech.push(t)
    scored.push({ t, score: strengthScore(t), h })
  }
  scored.sort((a, b) => b.score - a.score)

  const alerts: TechAlerts = {
    near52wHigh: tech
      .filter((t) => t.pctFrom52wHigh != null && t.pctFrom52wHigh >= -3)
      .map((t) => t.symbol),
    below200d: tech.filter((t) => t.above200d === false).map((t) => t.symbol),
    below50d: tech.filter((t) => t.above50d === false).map((t) => t.symbol),
    trendBroken: tech.filter((t) => t.trendBroken).map((t) => t.symbol),
    strongest: scored.slice(0, 5).map((s) => s.t.symbol),
    weakest: scored.slice(-3).map((s) => s.t.symbol),
  }

  const setupCandidates: SetupCandidate[] = scored
    .filter((s) => s.score >= 5)
    .slice(0, 5)
    .map(({ t, score, h }) => {
      const swingLow = recentSwingLow(h.closes)
      const ma50 = sma(h.closes, 50)
      const support =
        swingLow != null && ma50 != null
          ? Math.max(swingLow, ma50)
          : (swingLow ?? ma50)
      const high52 = Math.max(...h.closes.slice(-252), h.last)
      return {
        ticker: t.symbol,
        score,
        last: t.last,
        support: support != null ? Math.round(support * 100) / 100 : undefined,
        resistance: Math.round(high52 * 100) / 100,
        sma50: t.sma50,
        sma200: t.sma200,
        rsi14: t.rsi14,
        pctFrom52wHigh: t.pctFrom52wHigh,
        ret20d: t.ret20d,
      }
    })

  return { tech, alerts, setupCandidates }
}
