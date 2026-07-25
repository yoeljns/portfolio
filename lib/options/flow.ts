import type { CboeChain } from "@/lib/data/cboe"
import type { TickerOptionsFlow } from "@/lib/types"

/**
 * Per-ticker options-flow summary: put/call OI ratio and the largest
 * open-interest strikes near spot (these often act as magnets/walls).
 */
export function computeFlow(chain: CboeChain): TickerOptionsFlow | undefined {
  if (!chain.options.length || !chain.spot) return undefined
  const near = chain.options.filter(
    (o) =>
      o.openInterest > 0 &&
      o.strike >= chain.spot * 0.85 &&
      o.strike <= chain.spot * 1.15,
  )
  if (!near.length) return undefined

  let putOi = 0
  let callOi = 0
  for (const o of near) {
    if (o.type === "put") putOi += o.openInterest
    else callOi += o.openInterest
  }

  const topOiStrikes = [...near]
    .sort((a, b) => b.openInterest - a.openInterest)
    .slice(0, 5)
    .map((o) => ({
      strike: o.strike,
      type: o.type,
      oi: Math.round(o.openInterest),
      pctFromSpot: Math.round(((o.strike - chain.spot) / chain.spot) * 1000) / 10,
    }))

  return {
    ticker: chain.symbol,
    spot: Math.round(chain.spot * 100) / 100,
    putCallOiRatio: callOi > 0 ? Math.round((putOi / callOi) * 100) / 100 : undefined,
    topOiStrikes,
  }
}
