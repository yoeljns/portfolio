import { readJson, writeJson, paths } from "@/lib/blob"
import { watchlistFileSchema, type WatchlistItem } from "@/lib/types"

export async function getWatchlist(): Promise<WatchlistItem[]> {
  const raw = await readJson(paths.watchlist)
  if (!raw) return []
  const parsed = watchlistFileSchema.safeParse(raw)
  return parsed.success ? parsed.data : []
}

export async function saveWatchlist(items: WatchlistItem[]): Promise<void> {
  const normalized = items.map((i) => ({ ...i, ticker: i.ticker.toUpperCase() }))
  // dedupe by ticker, keep first occurrence
  const seen = new Set<string>()
  const unique = normalized.filter((i) =>
    seen.has(i.ticker) ? false : (seen.add(i.ticker), true),
  )
  await writeJson(paths.watchlist, watchlistFileSchema.parse(unique))
}
