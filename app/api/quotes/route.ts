import { NextResponse } from "next/server"
import { getQuotes } from "@/lib/data/yahoo"
import { readJson, writeJson, paths } from "@/lib/blob"
import { getAllTickers } from "@/lib/portfolio/store"
import { getWatchlist } from "@/lib/portfolio/watchlist"
import type { Quote } from "@/lib/types"

export const dynamic = "force-dynamic"

const CACHE_TTL_MS = 15 * 60 * 1000

type QuotesCache = { quotes: Quote[]; fetchedAt: string }

export async function GET(req: Request) {
  const url = new URL(req.url)
  const force = url.searchParams.get("force") === "1"

  if (!force) {
    const cache = await readJson<QuotesCache>(paths.quotesCache)
    if (cache && Date.now() - Date.parse(cache.fetchedAt) < CACHE_TTL_MS) {
      return NextResponse.json({ ...cache, cached: true })
    }
  }

  const [held, watchlist] = await Promise.all([
    getAllTickers(),
    getWatchlist().catch(() => []),
  ])
  const heldSet = new Set(held)
  const tickers = [...new Set([...held, ...watchlist.map((w) => w.ticker)])]
  if (!tickers.length) {
    return NextResponse.json({ quotes: [], fetchedAt: new Date().toISOString() })
  }
  const quotes = (await getQuotes(tickers)).map((q) =>
    heldSet.has(q.symbol.toUpperCase()) ? q : { ...q, watchlist: true },
  )
  const payload: QuotesCache = { quotes, fetchedAt: new Date().toISOString() }
  await writeJson(paths.quotesCache, payload)
  return NextResponse.json({ ...payload, cached: false })
}
