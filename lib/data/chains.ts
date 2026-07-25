import { getCboeChain, type CboeChain } from "./cboe"
import { readJson, writeJson, paths } from "@/lib/blob"
import type { OptionPosition } from "@/lib/types"

/**
 * Blob-cached CBOE chain layer. One fetch per underlying per TTL window,
 * trimmed to what the app uses (±30% strikes, ≤120 days out) — EXCEPT that
 * contracts matching the user's own open positions are always retained
 * regardless of band, so LEAPS and deep-ITM positions keep live mid marks.
 * A 404 means "no listed options" — cached as an empty chain, not an error.
 */

export type CachedChain = CboeChain & {
  fetchedAt: string
  noOptions?: boolean
  keptKeys?: string[] // position contract keys retained beyond the band
}

const TTL_MS = 15 * 60 * 1000
const STRIKE_BAND = 0.3
const MAX_DAYS_OUT = 120

export function contractKey(o: { expiry: string; type: string; strike: number }): string {
  return `${o.expiry}|${o.type}|${o.strike}`
}

/** Contract keys of open positions, grouped by underlying. */
export function positionKeysByUnderlying(
  positions: OptionPosition[],
): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>()
  for (const p of positions) {
    if (p.status !== "open") continue
    const t = p.underlying.toUpperCase()
    if (!map.has(t)) map.set(t, new Set())
    map.get(t)!.add(contractKey(p))
  }
  return map
}

function trim(chain: CboeChain, keep?: Set<string>): CboeChain & { keptKeys?: string[] } {
  const horizon = new Date(Date.now() + MAX_DAYS_OUT * 86400_000)
    .toISOString()
    .slice(0, 10)
  const today = new Date().toISOString().slice(0, 10)
  const kept = new Set<string>()
  const options = chain.options.filter((o) => {
    if (o.expiry < today) return false
    const key = contractKey(o)
    if (keep?.has(key)) {
      kept.add(key)
      return true
    }
    return (
      o.expiry <= horizon &&
      o.strike >= chain.spot * (1 - STRIKE_BAND) &&
      o.strike <= chain.spot * (1 + STRIKE_BAND)
    )
  })
  return { ...chain, options, keptKeys: [...kept] }
}

export async function getChain(
  ticker: string,
  {
    maxAgeMs = TTL_MS,
    keep,
  }: { maxAgeMs?: number; keep?: Set<string> } = {},
): Promise<CachedChain | null> {
  const t = ticker.toUpperCase()
  const cached = await readJson<CachedChain>(paths.chainCache(t))
  if (cached && Date.now() - Date.parse(cached.fetchedAt) < maxAgeMs) {
    if (cached.noOptions) return null
    // Cache is only valid if every required position contract survived its
    // trim (a doc cached by a band-only caller may lack position strikes).
    const cachedKeys = new Set([
      ...(cached.keptKeys ?? []),
      ...cached.options.map(contractKey),
    ])
    const missing = keep ? [...keep].some((k) => !cachedKeys.has(k)) : false
    if (!missing) return cached
  }
  try {
    const chain = trim(await getCboeChain(t), keep)
    const doc: CachedChain = { ...chain, fetchedAt: new Date().toISOString() }
    await writeJson(paths.chainCache(t), doc).catch(() => {})
    return doc
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    if (/404|empty chain/i.test(msg)) {
      // remember "no options" so we don't refetch every call
      const doc = {
        symbol: t,
        spot: 0,
        asOf: "",
        options: [],
        fetchedAt: new Date().toISOString(),
        noOptions: true,
      } as CachedChain
      await writeJson(paths.chainCache(t), doc).catch(() => {})
      return null
    }
    // transient failure: serve stale cache if we have one
    if (cached && !cached.noOptions) return cached
    return null
  }
}

export async function getChains(
  tickers: string[],
  {
    concurrency = 3,
    maxAgeMs = TTL_MS,
    keepByTicker,
  }: {
    concurrency?: number
    maxAgeMs?: number
    keepByTicker?: Map<string, Set<string>>
  } = {},
): Promise<Map<string, CachedChain>> {
  const map = new Map<string, CachedChain>()
  const queue = [...new Set(tickers.map((t) => t.toUpperCase()))]
  async function worker() {
    while (queue.length) {
      const t = queue.shift()
      if (!t) return
      const chain = await getChain(t, { maxAgeMs, keep: keepByTicker?.get(t) })
      if (chain) map.set(t, chain)
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))
  return map
}
