import type { CboeChain } from "@/lib/data/cboe"
import type { GexProfile } from "@/lib/types"

/**
 * Dealer gamma exposure (GEX) from an options chain.
 *
 * Convention (standard "naive GEX"): dealers are assumed long calls / short puts
 * against customer flow, so per contract:
 *   GEX_i = gamma_i × OI_i × 100 × spot² × 0.01   (calls positive, puts negative)
 * i.e. dollar gamma per 1% move in the underlying.
 *
 * Positive total → dealers dampen moves (buy dips, sell rips).
 * Negative total → dealers amplify moves (sell into falls).
 * The flip point is the spot level where cumulative GEX crosses zero.
 */

const MAX_DAYS_OUT = 45

export function computeGex(chain: CboeChain): GexProfile {
  const { spot } = chain
  const today = new Date().toISOString().slice(0, 10)
  const horizon = new Date(Date.now() + MAX_DAYS_OUT * 86400_000)
    .toISOString()
    .slice(0, 10)

  const usable = chain.options.filter(
    (o) =>
      o.expiry >= today &&
      o.expiry <= horizon &&
      o.openInterest > 0 &&
      o.gamma > 0 &&
      o.strike > spot * 0.7 &&
      o.strike < spot * 1.3,
  )

  const byStrikeMap = new Map<number, number>()
  let total = 0
  let putOi = 0
  let callOi = 0
  let putVol = 0
  let callVol = 0
  const expiries = new Set<string>()

  for (const o of usable) {
    const sign = o.type === "call" ? 1 : -1
    const gex = sign * o.gamma * o.openInterest * 100 * spot * spot * 0.01
    total += gex
    byStrikeMap.set(o.strike, (byStrikeMap.get(o.strike) ?? 0) + gex)
    expiries.add(o.expiry)
    if (o.type === "put") {
      putOi += o.openInterest
      putVol += o.volume
    } else {
      callOi += o.openInterest
      callVol += o.volume
    }
  }

  const strikes = [...byStrikeMap.keys()].sort((a, b) => a - b)
  const byStrike = strikes.map((strike) => ({
    strike,
    gexBn: Math.round((byStrikeMap.get(strike)! / 1e9) * 1000) / 1000,
  }))

  // Flip point: walk strikes from low to high accumulating GEX; the strike
  // where the cumulative sum changes sign approximates the zero-gamma level.
  let flipPoint: number | undefined
  let cum = 0
  let prevSign = 0
  for (const strike of strikes) {
    cum += byStrikeMap.get(strike)!
    const s = Math.sign(cum)
    if (prevSign !== 0 && s !== 0 && s !== prevSign) {
      flipPoint = strike
      break
    }
    if (s !== 0) prevSign = s
  }

  return {
    spot,
    totalGexBn: Math.round((total / 1e9) * 100) / 100,
    flipPoint,
    regime: total >= 0 ? "positive" : "negative",
    byStrike,
    putCallOiRatio: callOi > 0 ? Math.round((putOi / callOi) * 100) / 100 : undefined,
    putCallVolumeRatio: callVol > 0 ? Math.round((putVol / callVol) * 100) / 100 : undefined,
    expiriesUsed: [...expiries].sort(),
    source: `CBOE delayed chain ${chain.symbol} (OI as of prior close)`,
    asOf: chain.asOf,
  }
}
