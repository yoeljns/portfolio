import type { NewsItem } from "@/lib/types"

/** Yahoo Finance per-ticker RSS headlines. */

function extractTag(xml: string, tag: string): string | undefined {
  const m = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))
  if (!m) return undefined
  return m[1]
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim()
}

export async function getTickerNews(ticker: string, max = 8): Promise<NewsItem[]> {
  const res = await fetch(
    `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(ticker)}&region=US&lang=en-US`,
    { headers: { "User-Agent": "Mozilla/5.0" }, cache: "no-store" },
  )
  if (!res.ok) throw new Error(`Yahoo RSS HTTP ${res.status} for ${ticker}`)
  const xml = await res.text()
  const items: NewsItem[] = []
  const itemBlocks = xml.split("<item>").slice(1)
  for (const block of itemBlocks.slice(0, max)) {
    const title = extractTag(block, "title")
    const link = extractTag(block, "link")
    if (!title || !link) continue
    items.push({
      ticker,
      title,
      link,
      pubDate: extractTag(block, "pubDate"),
      source: "Yahoo Finance",
    })
  }
  return items
}

export async function getPortfolioNews(tickers: string[], maxPerTicker = 6): Promise<NewsItem[]> {
  const results = await Promise.allSettled(
    [...new Set(tickers)].map((t) => getTickerNews(t, maxPerTicker)),
  )
  const seen = new Set<string>()
  const all: NewsItem[] = []
  for (const r of results) {
    if (r.status !== "fulfilled") continue
    for (const item of r.value) {
      if (seen.has(item.link)) continue
      seen.add(item.link)
      all.push(item)
    }
  }
  return all
}
