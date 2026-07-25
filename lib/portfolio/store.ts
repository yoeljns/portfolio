import { readJson, writeJson, paths } from "@/lib/blob"
import {
  portfolioDataSchema,
  tradesFileSchema,
  type PortfolioData,
  type Trade,
} from "@/lib/types"

const EMPTY_PORTFOLIO: PortfolioData = {
  subPortfolios: [{ id: "core", name: "Core" }],
  tickerMeta: {},
  options: [],
}

/**
 * Mutations are serialized through a module-level promise chain and re-read
 * the blob immediately before applying, so concurrent same-instance writers
 * (e.g. an options PATCH racing a trades POST) can't clobber each other.
 * Cross-instance races remain possible but the stale window shrinks to a
 * single put() duration — acceptable for a single-user app.
 */
let writeChain: Promise<unknown> = Promise.resolve()

function serialize<T>(work: () => Promise<T>): Promise<T> {
  const next = writeChain.then(work, work)
  writeChain = next.catch(() => {})
  return next
}

/** Return null from `fn` to skip the write entirely (no-op mutation). */
export function updatePortfolioData(
  fn: (data: PortfolioData) => PortfolioData | null | Promise<PortfolioData | null>,
): Promise<PortfolioData | null> {
  return serialize(async () => {
    const data = await getPortfolioData()
    const next = await fn(data)
    if (next !== null) await savePortfolioData(next)
    return next
  })
}

export function updateTrades(
  fn: (trades: Trade[]) => Trade[] | null | Promise<Trade[] | null>,
): Promise<Trade[] | null> {
  return serialize(async () => {
    const trades = await getTrades()
    const next = await fn(trades)
    if (next !== null) await saveTrades(next)
    return next
  })
}

export async function getPortfolioData(): Promise<PortfolioData> {
  const raw = await readJson(paths.holdings)
  if (!raw) return EMPTY_PORTFOLIO
  const parsed = portfolioDataSchema.safeParse(raw)
  return parsed.success ? parsed.data : EMPTY_PORTFOLIO
}

export async function savePortfolioData(data: PortfolioData): Promise<void> {
  await writeJson(paths.holdings, portfolioDataSchema.parse(data))
}

export async function getTrades(): Promise<Trade[]> {
  const raw = await readJson(paths.trades)
  if (!raw) return []
  const parsed = tradesFileSchema.safeParse(raw)
  return parsed.success
    ? parsed.data.sort((a, b) => a.date.localeCompare(b.date))
    : []
}

export async function saveTrades(trades: Trade[]): Promise<void> {
  await writeJson(paths.trades, tradesFileSchema.parse(trades))
}

/** All tickers currently or previously traded plus option underlyings. */
export async function getAllTickers(): Promise<string[]> {
  const [data, trades] = await Promise.all([getPortfolioData(), getTrades()])
  const set = new Set<string>()
  for (const t of trades) set.add(t.ticker.toUpperCase())
  for (const o of data.options) if (o.status === "open") set.add(o.underlying.toUpperCase())
  return [...set]
}
