import { readJson, writeJson, paths } from "@/lib/blob"
import type { MarketSnapshot, Trade } from "@/lib/types"

/**
 * Daily portfolio-value history and flow-adjusted performance.
 * Return math (Modified-Dietz-style, simplified to whole-day flows):
 *   r_t = (V_t − V_{t−1} − F_t) / (V_{t−1} + F_t)
 * where F_t is net cash invested that day (buys − sells). This prevents a
 * deposit/purchase from showing up as "return". Tracking starts on the first
 * cron run after deploy — history cannot be backfilled from free sources.
 */

export type PerfPoint = {
  date: string
  totalValue: number
  totalCost: number
  netFlows: number
  spyClose?: number
  qqqClose?: number
  optionsMarkValue?: number
}

export type PerfHistory = { points: PerfPoint[] }

const MAX_POINTS = 1500

export async function appendPerfPoint(
  date: string,
  snap: MarketSnapshot,
  trades: Trade[],
): Promise<void> {
  const summary = snap.portfolio?.summary
  if (!summary || summary.totalValue <= 0) return // nothing tracked yet

  const netFlows = trades
    .filter((t) => t.date === date)
    .reduce(
      (s, t) => s + (t.side === "buy" ? 1 : -1) * t.quantity * t.price,
      0,
    )

  const spy = snap.indices.find((i) => i.symbol === "SPY")
  const qqq = snap.indices.find((i) => i.symbol === "QQQ")
  const optionsMarkValue = snap.portfolio?.optionsAnalysis?.marks
    .filter((m) => m.method === "mid")
    .reduce((s, m) => s + (m.currentValue ?? 0), 0)

  const doc =
    (await readJson<PerfHistory>(paths.perfHistory)) ?? ({ points: [] } as PerfHistory)
  const point: PerfPoint = {
    date,
    totalValue: summary.totalValue,
    totalCost: summary.totalCost,
    netFlows: Math.round(netFlows * 100) / 100,
    spyClose: spy?.last,
    qqqClose: qqq?.last,
    optionsMarkValue:
      optionsMarkValue != null ? Math.round(optionsMarkValue * 100) / 100 : undefined,
  }
  const idx = doc.points.findIndex((p) => p.date === date)
  if (idx >= 0) doc.points[idx] = point
  else doc.points.push(point)
  doc.points.sort((a, b) => a.date.localeCompare(b.date))
  doc.points = doc.points.slice(-MAX_POINTS)
  await writeJson(paths.perfHistory, doc)
}

export type PerfStats = {
  firstDate: string
  lastDate: string
  days: number
  totalReturnPct: number
  spyReturnPct?: number
  qqqReturnPct?: number
  vsSpyPct?: number
  bestDay?: { date: string; pct: number }
  worstDay?: { date: string; pct: number }
  maxDrawdownPct: number
  series: { date: string; portfolio: number; spy?: number; qqq?: number }[]
}

/**
 * `trades` is the live ledger: flows for the interval prev→cur are summed
 * over the half-open window [prev.date, cur.date). Points are captured
 * pre-market (~4:30 AM ET), so a trade dated D happens AFTER V(D) was
 * measured and belongs to the interval that ends at V(D+1) — using the
 * stored same-day netFlows would count backfilled/later trades as return.
 */
export function computePerformance(
  points: PerfPoint[],
  trades: Trade[] = [],
): PerfStats | null {
  if (points.length < 2) return null
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date))
  const flowBetween = (from: string, to: string) =>
    trades
      .filter((t) => t.date >= from && t.date < to)
      .reduce((s, t) => s + (t.side === "buy" ? 1 : -1) * t.quantity * t.price, 0)

  // daily flow-adjusted returns → compounded index (base 100)
  const series: PerfStats["series"] = []
  let index = 100
  let best: { date: string; pct: number } | undefined
  let worst: { date: string; pct: number } | undefined
  let peak = 100
  let maxDrawdown = 0

  const first = sorted[0]
  series.push({
    date: first.date,
    portfolio: 100,
    spy: first.spyClose != null ? 100 : undefined,
    qqq: first.qqqClose != null ? 100 : undefined,
  })

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1]
    const cur = sorted[i]
    const flow = trades.length ? flowBetween(prev.date, cur.date) : cur.netFlows
    const denom = prev.totalValue + flow
    const r = denom > 0 ? (cur.totalValue - prev.totalValue - flow) / denom : 0
    index *= 1 + r
    const pct = r * 100
    if (!best || pct > best.pct) best = { date: cur.date, pct: round2(pct) }
    if (!worst || pct < worst.pct) worst = { date: cur.date, pct: round2(pct) }
    peak = Math.max(peak, index)
    maxDrawdown = Math.min(maxDrawdown, (index - peak) / peak)

    series.push({
      date: cur.date,
      portfolio: round2(index),
      spy:
        cur.spyClose != null && first.spyClose
          ? round2((cur.spyClose / first.spyClose) * 100)
          : undefined,
      qqq:
        cur.qqqClose != null && first.qqqClose
          ? round2((cur.qqqClose / first.qqqClose) * 100)
          : undefined,
    })
  }

  const last = sorted[sorted.length - 1]
  const totalReturnPct = round2(index - 100)
  const spyReturnPct =
    last.spyClose != null && first.spyClose
      ? round2((last.spyClose / first.spyClose - 1) * 100)
      : undefined
  const qqqReturnPct =
    last.qqqClose != null && first.qqqClose
      ? round2((last.qqqClose / first.qqqClose - 1) * 100)
      : undefined

  return {
    firstDate: first.date,
    lastDate: last.date,
    days: sorted.length,
    totalReturnPct,
    spyReturnPct,
    qqqReturnPct,
    vsSpyPct: spyReturnPct != null ? round2(totalReturnPct - spyReturnPct) : undefined,
    bestDay: best,
    worstDay: worst,
    maxDrawdownPct: round2(maxDrawdown * 100),
    series,
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100
