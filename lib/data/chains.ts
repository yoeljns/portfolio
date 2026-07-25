import { getCboeChain, type CboeChain } from "./cboe"
import { readJson, writeJson, paths } from "@/lib/blob"

/**
 * Blob-cached CBOE chain layer. One fetch per underlying per TTL window,
 * trimmed to what the app actually uses (±30% strikes, ≤120 days out) so
 * cache docs stay small. A 404 means "no listed options" — cached as an
 * empty chain, not treated as an error.
 */

export type CachedChain = CboeChain & { fetchedAt: string; noOptions?: boolean }

const TTL_MS = 15 * 60 * 1000
const STRIKE_BAND = 0.3
const MAX_DAYS_OUT = 120

function trim(chain: CboeChain): CboeChain {
  const horizon = new Date(Date.now() + MAX_DAYS_OUT * 86400_000)
    .toISOString()
    .slice(0, 10)
  const today = new Date().toISOString().slice(0, 10)
  return {
    ...chain,
    options: chain.options.filter(
      (o) =>
        o.expiry >= today &&
        o.expiry <= horizon &&
        o.strike >= chain.spot * (1 - STRIKE_BAND) &&
        o.strike <= chain.spot * (1 + STRIKE_BAND),
    ),
  }
}

export async function getChain(
  ticker: string,
  { maxAgeMs = TTL_MS }: { maxAgeMs?: number } = {},
): Promise<CachedChain | null> {
  const t = ticker.toUpperCase()
  const cached = await readJson<CachedChain>(paths.chainCache(t))
  if (cached && Date.now() - Date.parse(cached.fetchedAt) < maxAgeMs) {
    return cached.noOptions ? null : cached
  }
  try {
    const chain = trim(await getCboeChain(t))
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
  { concurrency = 3, maxAgeMs = TTL_MS }: { concurrency?: number; maxAgeMs?: number } = {},
): Promise<Map<string, CachedChain>> {
  const map = new Map<string, CachedChain>()
  const queue = [...new Set(tickers.map((t) => t.toUpperCase()))]
  async function worker() {
    while (queue.length) {
      const t = queue.shift()
      if (!t) return
      const chain = await getChain(t, { maxAgeMs })
      if (chain) map.set(t, chain)
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))
  return map
}
