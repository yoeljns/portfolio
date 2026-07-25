import { put, list, del } from "@vercel/blob"

/**
 * Vercel Blob as a tiny JSON document store.
 * Paths are stable (no random suffix) and overwritable.
 * Blob URLs are public-but-unguessable; all app reads go through
 * auth-gated server code, never by handing blob URLs to the client.
 */

const STORE_PREFIX = "invest/"

function fullPath(path: string) {
  return STORE_PREFIX + path
}

export async function writeJson(path: string, data: unknown): Promise<void> {
  await put(fullPath(path), JSON.stringify(data), {
    access: "public",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
    cacheControlMaxAge: 0,
  })
}

export async function readJson<T = unknown>(path: string): Promise<T | null> {
  try {
    const { blobs } = await list({ prefix: fullPath(path), limit: 1 })
    const blob = blobs.find((b) => b.pathname === fullPath(path))
    if (!blob) return null
    const res = await fetch(blob.url, { cache: "no-store" })
    if (!res.ok) return null
    return (await res.json()) as T
  } catch {
    return null
  }
}

export async function deleteJson(path: string): Promise<void> {
  try {
    const { blobs } = await list({ prefix: fullPath(path), limit: 1 })
    const blob = blobs.find((b) => b.pathname === fullPath(path))
    if (blob) await del(blob.url)
  } catch {
    // ignore
  }
}

/** List report dates (folders under reports/), newest first. */
export async function listReportDates(): Promise<string[]> {
  try {
    const { blobs } = await list({ prefix: fullPath("reports/"), limit: 1000 })
    const dates = new Set<string>()
    for (const b of blobs) {
      const m = b.pathname.match(/reports\/(\d{4}-\d{2}-\d{2})\//)
      if (m) dates.add(m[1])
    }
    return [...dates].sort().reverse()
  } catch {
    return []
  }
}

export const paths = {
  holdings: "data/holdings.json",
  trades: "data/trades.json",
  watchlist: "data/watchlist.json",
  settings: "data/settings.json",
  quotesCache: "cache/quotes.json",
  chainCache: (ticker: string) => `cache/chains/${ticker.toUpperCase()}.json`,
  ivHistory: "history/iv.json",
  perfHistory: "history/portfolio-value.json",
  alerts: (date: string) => `alerts/${date}.json`,
  alertsLatest: "alerts/latest.json",
  snapshot: (date: string) => `reports/${date}/snapshot.json`,
  report: (date: string, kind: string) => `reports/${date}/${kind}.json`,
  status: (date: string) => `reports/${date}/status.json`,
}
