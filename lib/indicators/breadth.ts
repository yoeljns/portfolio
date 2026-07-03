import type { TickerTech, BreadthSummary } from "@/lib/types"

/** Sector rotation proxies: relative 5d/20d returns vs SPY (real flow data isn't free). */
export function computeBreadth(
  sectors: (TickerTech & { sector: string })[],
  spy?: TickerTech,
  rsp?: TickerTech,
): BreadthSummary {
  const spyRet5d = spy?.ret5d ?? 0
  const spyRet20d = spy?.ret20d ?? 0

  const rotationMap = sectors.map((s) => ({
    sector: s.sector,
    ticker: s.symbol,
    ret1d: s.changePct1d,
    relRet5d: s.ret5d != null ? round2(s.ret5d - spyRet5d) : undefined,
    relRet20d: s.ret20d != null ? round2(s.ret20d - spyRet20d) : undefined,
  }))

  const ranked = rotationMap
    .filter((r) => r.relRet5d != null)
    .sort((a, b) => (b.relRet5d ?? 0) - (a.relRet5d ?? 0))

  let rspVsSpy: BreadthSummary["rspVsSpy"]
  if (rsp?.ret20d != null && spy?.ret20d != null) {
    const diff = rsp.ret20d - spy.ret20d
    rspVsSpy = {
      ratioTrend: diff > 0.5 ? "improving" : diff < -0.5 ? "deteriorating" : "flat",
      rspRet20d: rsp.ret20d,
      spyRet20d: spy.ret20d,
    }
  }

  return {
    sectorsUp1d: sectors.filter((s) => (s.changePct1d ?? 0) > 0).length,
    sectorsTotal: sectors.length,
    strongestSectors5d: ranked.slice(0, 3).map((r) => ({
      sector: r.sector,
      ticker: r.ticker,
      relRet5d: r.relRet5d!,
    })),
    weakestSectors5d: ranked.slice(-3).reverse().map((r) => ({
      sector: r.sector,
      ticker: r.ticker,
      relRet5d: r.relRet5d!,
    })),
    rotationMap,
    rspVsSpy,
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}
