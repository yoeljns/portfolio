import type { Position, TickerHistory, EconEvent, RiskMetrics } from "@/lib/types"

function correlation(a: number[], b: number[]): number | undefined {
  const n = Math.min(a.length, b.length)
  if (n < 20) return undefined
  const ax = a.slice(-n)
  const bx = b.slice(-n)
  const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length
  const ma = mean(ax)
  const mb = mean(bx)
  let cov = 0
  let va = 0
  let vb = 0
  for (let i = 0; i < n; i++) {
    cov += (ax[i] - ma) * (bx[i] - mb)
    va += (ax[i] - ma) ** 2
    vb += (bx[i] - mb) ** 2
  }
  if (va === 0 || vb === 0) return undefined
  return Math.round((cov / Math.sqrt(va * vb)) * 100) / 100
}

function dailyReturns(closes: number[], days: number): number[] {
  const slice = closes.slice(-(days + 1))
  const rets: number[] = []
  for (let i = 1; i < slice.length; i++) {
    if (slice[i - 1] > 0) rets.push(slice[i] / slice[i - 1] - 1)
  }
  return rets
}

export function computeRisk(
  positions: (Position & { theme?: string })[],
  histories: Map<string, TickerHistory>,
  benchmarks: { smh?: TickerHistory; spy?: TickerHistory },
  events: EconEvent[],
): RiskMetrics {
  const withValue = positions.filter((p) => (p.marketValue ?? 0) > 0)
  const total = withValue.reduce((s, p) => s + (p.marketValue ?? 0), 0)

  let topPositionPct: number | undefined
  let top3Pct: number | undefined
  let hhi: number | undefined
  const themeMap = new Map<string, number>()

  if (total > 0) {
    const weights = withValue
      .map((p) => ({ p, w: (p.marketValue ?? 0) / total }))
      .sort((a, b) => b.w - a.w)
    topPositionPct = Math.round(weights[0].w * 1000) / 10
    top3Pct =
      Math.round(weights.slice(0, 3).reduce((s, x) => s + x.w, 0) * 1000) / 10
    hhi = Math.round(weights.reduce((s, x) => s + (x.w * 100) ** 2, 0))
    for (const { p, w } of weights) {
      const theme = p.theme ?? "Other"
      themeMap.set(theme, (themeMap.get(theme) ?? 0) + w)
    }
  }

  const smhRets = benchmarks.smh ? dailyReturns(benchmarks.smh.closes, 60) : []
  const spyRets = benchmarks.spy ? dailyReturns(benchmarks.spy.closes, 60) : []
  const corrsSMH: number[] = []
  const corrsSPY: number[] = []
  for (const p of withValue) {
    const h = histories.get(p.ticker)
    if (!h) continue
    const rets = dailyReturns(h.closes, 60)
    const cSMH = smhRets.length ? correlation(rets, smhRets) : undefined
    const cSPY = spyRets.length ? correlation(rets, spyRets) : undefined
    if (cSMH != null) corrsSMH.push(cSMH)
    if (cSPY != null) corrsSPY.push(cSPY)
  }
  const avg = (xs: number[]) =>
    xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 100) / 100 : undefined

  return {
    topPositionPct,
    top3Pct,
    hhi,
    themeWeights: [...themeMap.entries()]
      .map(([theme, w]) => ({ theme, pct: Math.round(w * 1000) / 10 }))
      .sort((a, b) => b.pct - a.pct),
    avgCorrelationToSMH: avg(corrsSMH),
    avgCorrelationToSPY: avg(corrsSPY),
    upcomingHighImpactEvents: events.filter((e) => e.importance === "high"),
  }
}
