import { NextResponse } from "next/server"
import { getQuotes } from "@/lib/data/yahoo"
import { readJson, writeJson, paths } from "@/lib/blob"
import { getAllTickers } from "@/lib/portfolio/store"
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

  const tickers = await getAllTickers()
  if (!tickers.length) {
    return NextResponse.json({ quotes: [], fetchedAt: new Date().toISOString() })
  }
  const quotes = await getQuotes(tickers)
  const payload: QuotesCache = { quotes, fetchedAt: new Date().toISOString() }
  await writeJson(paths.quotesCache, payload)
  return NextResponse.json({ ...payload, cached: false })
}
