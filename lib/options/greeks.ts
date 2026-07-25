import type { OptionMark, PortfolioGreeks, OptionPosition } from "@/lib/types"

/**
 * Portfolio-level greeks rollup from per-position marks.
 * Marks already carry side-signed greeks (short → negated), so:
 *   netDeltaDollars = Σ delta × contracts × 100 × spot
 *   thetaPerDay     = Σ theta × contracts × 100   ($ decay per day)
 *   vegaDollars     = Σ vega  × contracts × 100   ($ per 1 IV point)
 */
export function rollupGreeks(
  positions: OptionPosition[],
  marks: OptionMark[],
  spots: Map<string, number>,
): PortfolioGreeks | undefined {
  const open = positions.filter((p) => p.status === "open")
  if (!open.length) return undefined
  const byId = new Map(marks.map((m) => [m.positionId, m]))

  let netDeltaDollars = 0
  let thetaPerDay = 0
  let vegaDollars = 0
  let netGamma = 0
  let marked = 0

  for (const p of open) {
    const m = byId.get(p.id)
    if (!m || m.method !== "mid" || m.delta == null) continue
    marked++
    const mult = p.contracts * 100
    const spot = spots.get(p.underlying.toUpperCase()) ?? 0
    netDeltaDollars += m.delta * mult * spot
    thetaPerDay += (m.theta ?? 0) * mult
    vegaDollars += (m.vega ?? 0) * mult
    netGamma += (m.gamma ?? 0) * mult
  }

  return {
    netDeltaDollars: Math.round(netDeltaDollars),
    thetaPerDay: Math.round(thetaPerDay * 100) / 100,
    vegaDollars: Math.round(vegaDollars * 100) / 100,
    netGamma: Math.round(netGamma * 10000) / 10000,
    positionsMarked: marked,
    positionsTotal: open.length,
  }
}
