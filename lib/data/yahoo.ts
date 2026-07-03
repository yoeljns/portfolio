import type { TickerHistory, Quote } from "@/lib/types"

/**
 * Yahoo Finance v8 chart API — no auth required (unlike v7 quote/options).
 * Quotes come from chart meta, so one endpoint covers both quotes and history.
 * Fallback for plain US tickers: Stooq daily CSV.
 */

const HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"]
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"

async function yahooFetch(path: string): Promise<any> {
  let lastErr: unknown
  for (const host of HOSTS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(`https://${host}${path}`, {
          headers: { "User-Agent": UA, Accept: "application/json" },
          cache: "no-store",
        })
        if (res.status === 429 || res.status === 999) {
          lastErr = new Error(`Yahoo rate-limited (${res.status})`)
          await new Promise((r) => setTimeout(r, 800))
          continue
        }
        if (!res.ok) throw new Error(`Yahoo HTTP ${res.status}`)
        return await res.json()
      } catch (e) {
        lastErr = e
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr))
}

async function stooqHistory(symbol: string): Promise<TickerHistory> {
  // Stooq only covers plain US equities/ETFs (no ^indices, no =F futures)
  if (/[\^=]/.test(symbol)) throw new Error(`No Stooq fallback for ${symbol}`)
  const res = await fetch(
    `https://stooq.com/q/d/l/?s=${symbol.toLowerCase()}.us&i=d`,
    { headers: { "User-Agent": UA }, cache: "no-store" },
  )
  if (!res.ok) throw new Error(`Stooq HTTP ${res.status}`)
  const csv = await res.text()
  const lines = csv.trim().split("\n").slice(1)
  if (lines.length < 2) throw new Error(`Stooq empty for ${symbol}`)
  const rows = lines
    .map((l) => l.split(","))
    .filter((r) => r.length >= 5 && r[4] !== "")
    .slice(-260)
  const closes = rows.map((r) => Number(r[4]))
  const dates = rows.map((r) => r[0])
  return {
    symbol,
    closes,
    dates,
    last: closes[closes.length - 1],
    prevClose: closes[closes.length - 2],
  }
}

export async function getHistory(
  symbol: string,
  range = "1y",
  interval = "1d",
): Promise<TickerHistory> {
  try {
    const json = await yahooFetch(
      `/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`,
    )
    const result = json?.chart?.result?.[0]
    if (!result) throw new Error(`No chart data for ${symbol}`)
    const meta = result.meta ?? {}
    const timestamps: number[] = result.timestamp ?? []
    const rawCloses: (number | null)[] = result.indicators?.quote?.[0]?.close ?? []
    const closes: number[] = []
    const dates: string[] = []
    for (let i = 0; i < rawCloses.length; i++) {
      const c = rawCloses[i]
      if (c != null && Number.isFinite(c)) {
        closes.push(c)
        dates.push(new Date(timestamps[i] * 1000).toISOString().slice(0, 10))
      }
    }
    const last: number = meta.regularMarketPrice ?? closes[closes.length - 1]
    if (!Number.isFinite(last)) throw new Error(`No price for ${symbol}`)
    // NOTE: meta.chartPreviousClose is the close before the START of the range
    // (a year ago for range=1y), so it must not be used here. If the current
    // session's bar is already in the series, yesterday is closes[-2];
    // otherwise it's closes[-1].
    const lastBarIsToday =
      closes.length >= 1 && Math.abs(last - closes[closes.length - 1]) / last < 0.03
    const prevClose: number | undefined =
      meta.regularMarketPreviousClose ??
      (closes.length >= 2
        ? lastBarIsToday
          ? closes[closes.length - 2]
          : closes[closes.length - 1]
        : undefined)
    return { symbol, closes, dates, last, prevClose }
  } catch (e) {
    // Fallback chain: Stooq daily CSV (plain US tickers only)
    return stooqHistory(symbol)
  }
}

/** Quote-only fetch (1 day range = cheapest call). */
export async function getQuote(symbol: string): Promise<Quote> {
  const h = await getHistory(symbol, "5d", "1d")
  const changePct =
    h.prevClose && h.prevClose > 0 ? ((h.last - h.prevClose) / h.prevClose) * 100 : undefined
  return {
    symbol,
    price: h.last,
    prevClose: h.prevClose,
    changePct,
    asOf: new Date().toISOString(),
  }
}

/** Batched with limited concurrency to stay under Yahoo's radar. */
export async function getQuotes(symbols: string[]): Promise<Quote[]> {
  const out: Quote[] = []
  const queue = [...new Set(symbols)]
  const CONCURRENCY = 5
  async function worker() {
    while (queue.length) {
      const sym = queue.shift()
      if (!sym) return
      try {
        out.push(await getQuote(sym))
      } catch {
        // skip symbols that fail entirely
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  return out
}

export async function getHistories(
  symbols: string[],
  range = "1y",
): Promise<Map<string, TickerHistory>> {
  const map = new Map<string, TickerHistory>()
  const queue = [...new Set(symbols)]
  const CONCURRENCY = 5
  async function worker() {
    while (queue.length) {
      const sym = queue.shift()
      if (!sym) return
      try {
        map.set(sym, await getHistory(sym, range))
      } catch {
        // tolerate individual failures
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  return map
}
