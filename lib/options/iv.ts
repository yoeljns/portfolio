import { readJson, writeJson, paths } from "@/lib/blob"
import type { CachedChain } from "@/lib/data/chains"
import type { TickerIv } from "@/lib/types"

/**
 * Daily IV30 history per ticker, accumulated in Blob. IV rank needs history
 * that free APIs don't provide, so it builds up from deploy day onward —
 * ivRank stays null until ≥ MIN_OBS observations exist ("collecting data").
 */

export type IvHistoryDoc = {
  updatedAt: string
  series: Record<string, { date: string; iv30: number }[]>
}

const MIN_OBS = 20
const MAX_OBS = 400
const RANK_WINDOW = 252

export async function updateIvHistory(
  chains: Map<string, CachedChain>,
  date: string,
): Promise<IvHistoryDoc> {
  const doc =
    (await readJson<IvHistoryDoc>(paths.ivHistory)) ??
    ({ updatedAt: "", series: {} } as IvHistoryDoc)

  for (const [ticker, chain] of chains) {
    if (chain.iv30 == null || chain.iv30 <= 0) continue
    const series = doc.series[ticker] ?? []
    const existing = series.findIndex((p) => p.date === date)
    if (existing >= 0) series[existing] = { date, iv30: chain.iv30 }
    else series.push({ date, iv30: chain.iv30 })
    series.sort((a, b) => a.date.localeCompare(b.date))
    doc.series[ticker] = series.slice(-MAX_OBS)
  }
  doc.updatedAt = new Date().toISOString()
  await writeJson(paths.ivHistory, doc).catch(() => {})
  return doc
}

export function ivRank(series: { date: string; iv30: number }[]): number | undefined {
  const window = series.slice(-RANK_WINDOW)
  if (window.length < MIN_OBS) return undefined
  const values = window.map((p) => p.iv30)
  const min = Math.min(...values)
  const max = Math.max(...values)
  if (max <= min) return undefined
  const current = values[values.length - 1]
  return Math.round(((current - min) / (max - min)) * 100)
}

export function buildIvView(
  tickers: string[],
  chains: Map<string, CachedChain>,
  history: IvHistoryDoc,
): TickerIv[] {
  return tickers
    .map((t) => {
      const chain = chains.get(t.toUpperCase())
      const series = history.series[t.toUpperCase()] ?? []
      if (!chain?.iv30 && !series.length) return undefined
      return {
        ticker: t.toUpperCase(),
        iv30: chain?.iv30,
        iv30ChangePct: chain?.iv30ChangePct,
        ivRank: ivRank(series),
        observations: series.length,
      }
    })
    .filter(Boolean) as TickerIv[]
}
