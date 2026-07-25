import type { OptionPosition, OptionMark } from "@/lib/types"
import type { CboeChain, CboeOption } from "@/lib/data/cboe"
import { optionPnl } from "@/lib/portfolio/analytics"

/** Find the exact contract for a position in a chain. */
export function matchContract(
  chain: CboeChain,
  pos: OptionPosition,
): CboeOption | undefined {
  return chain.options.find(
    (o) =>
      o.expiry === pos.expiry &&
      o.type === pos.type &&
      Math.abs(o.strike - pos.strike) < 1e-6,
  )
}

/**
 * Mark one open position: CBOE mid price when a live contract quote exists,
 * otherwise the v1 intrinsic-value fallback (method labeled either way).
 * Sign convention: currentValue/pnl are from the owner's perspective.
 */
export function markPosition(
  pos: OptionPosition,
  chain?: CboeChain | null,
  underlyingSpot?: number,
): OptionMark {
  const mult = pos.contracts * 100
  const sideSign = pos.side === "long" ? 1 : -1
  const openCashflow = pos.premium * mult * (pos.side === "long" ? -1 : 1)

  const contract = chain ? matchContract(chain, pos) : undefined
  if (contract && contract.bid > 0 && contract.ask > 0) {
    const mid = (contract.bid + contract.ask) / 2
    const currentValue = mid * mult * sideSign
    const pnl = currentValue + openCashflow
    const basis = Math.abs(openCashflow)
    return {
      positionId: pos.id,
      method: "mid",
      mid: round2(mid),
      bid: contract.bid,
      ask: contract.ask,
      currentValue: round2(currentValue),
      pnl: round2(pnl),
      pnlPct: basis > 0 ? round2((pnl / basis) * 100) : undefined,
      delta: contract.delta * sideSign,
      gamma: contract.gamma * sideSign,
      theta: contract.theta * sideSign,
      vega: contract.vega * sideSign,
      iv: contract.iv || undefined,
    }
  }

  const spot = underlyingSpot ?? chain?.spot
  const fallback = optionPnl(pos, spot)
  return {
    positionId: pos.id,
    method: "intrinsic",
    currentValue: fallback.currentValue,
    pnl: fallback.pnl,
  }
}

export function markPositions(
  positions: OptionPosition[],
  chains: Map<string, CboeChain & { noOptions?: boolean }>,
  spots?: Map<string, number>,
): OptionMark[] {
  return positions
    .filter((p) => p.status === "open")
    .map((p) =>
      markPosition(
        p,
        chains.get(p.underlying.toUpperCase()) ?? null,
        spots?.get(p.underlying.toUpperCase()),
      ),
    )
}

const round2 = (n: number) => Math.round(n * 100) / 100
