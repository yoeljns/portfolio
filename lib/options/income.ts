import type { OptionPosition, OptionsIncome } from "@/lib/types"

/**
 * Premium-income view for short options (covered calls / cash-secured puts).
 * - premiumCollected by open month (credit received when the position opened)
 * - YTD collected
 * - collateral committed by open short positions (strike × 100 × contracts —
 *   an approximation: exact CC collateral is the shares, CSP is cash at strike)
 * - annualized yield = YTD collected / current open collateral, annualized by
 *   elapsed fraction of the year (rough, labeled in UI)
 */
export function computeIncome(
  positions: OptionPosition[],
  now = new Date(),
): OptionsIncome | undefined {
  const shorts = positions.filter((p) => p.side === "short")
  if (!shorts.length) return undefined

  const byMonth = new Map<string, number>()
  const year = now.getFullYear()
  let ytdCollected = 0

  for (const p of shorts) {
    const credit = p.premium * p.contracts * 100
    const month = p.openDate.slice(0, 7)
    byMonth.set(month, (byMonth.get(month) ?? 0) + credit)
    if (p.openDate.slice(0, 4) === String(year)) ytdCollected += credit
  }

  const openShortCollateral = shorts
    .filter((p) => p.status === "open")
    .reduce((s, p) => s + p.strike * 100 * p.contracts, 0)

  // Annualized yield uses time-weighted collateral-days (collateral × days
  // committed this year), so credits from closed/rolled positions aren't
  // divided by only what happens to be open right now.
  let collateralDays = 0
  const yearStartMs = new Date(year, 0, 1).getTime()
  for (const p of shorts) {
    const openMs = Math.max(new Date(p.openDate).getTime(), yearStartMs)
    const closeMs =
      p.status === "closed" && p.closeDate
        ? new Date(p.closeDate).getTime()
        : now.getTime()
    const days = (Math.min(closeMs, now.getTime()) - openMs) / 86400_000
    if (days > 0) collateralDays += p.strike * 100 * p.contracts * days
  }
  let annualizedYieldPct: number | undefined
  const dayOfYear = (now.getTime() - yearStartMs) / 86400_000
  if (collateralDays > 0 && dayOfYear > 14) {
    annualizedYieldPct =
      Math.round((ytdCollected / collateralDays) * 365 * 1000) / 10
  }

  return {
    byMonth: [...byMonth.entries()]
      .map(([month, premiumCollected]) => ({
        month,
        premiumCollected: Math.round(premiumCollected * 100) / 100,
      }))
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-12),
    ytdCollected: Math.round(ytdCollected * 100) / 100,
    openShortCollateral: Math.round(openShortCollateral),
    annualizedYieldPct,
  }
}

/** Realized P&L across closed option positions + open credits are NOT counted. */
export function realizedOptionsPnl(positions: OptionPosition[]): number {
  let total = 0
  for (const p of positions) {
    if (p.status !== "closed") continue
    const mult = p.contracts * 100
    const open = p.premium * mult * (p.side === "long" ? -1 : 1)
    const close = (p.closePremium ?? 0) * mult * (p.side === "long" ? 1 : -1)
    total += open + close
  }
  return Math.round(total * 100) / 100
}
