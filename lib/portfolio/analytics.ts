import type {
  Trade,
  Position,
  PortfolioData,
  PortfolioSummary,
  Quote,
  OptionPosition,
} from "@/lib/types"

/**
 * FIFO lot accounting. Trades are processed in date order per
 * (ticker, subPortfolio); sells consume the oldest lots first.
 */
export function computePositions(trades: Trade[]): Position[] {
  type Lot = { quantity: number; price: number }
  const book = new Map<string, { lots: Lot[]; realized: number }>()

  const sorted = [...trades].sort((a, b) => a.date.localeCompare(b.date))
  for (const t of sorted) {
    const key = `${t.ticker.toUpperCase()}|${t.subPortfolioId}`
    if (!book.has(key)) book.set(key, { lots: [], realized: 0 })
    const entry = book.get(key)!
    if (t.side === "buy") {
      entry.lots.push({ quantity: t.quantity, price: t.price })
    } else {
      let remaining = t.quantity
      while (remaining > 0 && entry.lots.length) {
        const lot = entry.lots[0]
        const consumed = Math.min(lot.quantity, remaining)
        entry.realized += consumed * (t.price - lot.price)
        lot.quantity -= consumed
        remaining -= consumed
        if (lot.quantity <= 1e-9) entry.lots.shift()
      }
      // Oversells (short positions) aren't modeled; excess is ignored.
    }
  }

  const positions: Position[] = []
  for (const [key, entry] of book) {
    const [ticker, subPortfolioId] = key.split("|")
    const quantity = entry.lots.reduce((s, l) => s + l.quantity, 0)
    const costBasis = entry.lots.reduce((s, l) => s + l.quantity * l.price, 0)
    if (quantity <= 1e-9 && entry.realized === 0) continue
    positions.push({
      ticker,
      subPortfolioId,
      quantity: round4(quantity),
      avgCost: quantity > 0 ? round4(costBasis / quantity) : 0,
      costBasis: round2(costBasis),
      realizedPnl: round2(entry.realized),
    })
  }
  return positions.sort((a, b) => a.ticker.localeCompare(b.ticker))
}

export function enrichWithQuotes(positions: Position[], quotes: Quote[]): Position[] {
  const qmap = new Map(quotes.map((q) => [q.symbol.toUpperCase(), q]))
  return positions.map((p) => {
    const q = qmap.get(p.ticker)
    if (!q || p.quantity <= 0) return p
    const marketValue = p.quantity * q.price
    return {
      ...p,
      last: q.price,
      marketValue: round2(marketValue),
      unrealizedPnl: round2(marketValue - p.costBasis),
      unrealizedPnlPct:
        p.costBasis > 0 ? round2(((marketValue - p.costBasis) / p.costBasis) * 100) : undefined,
      dayChangePct: q.changePct != null ? round2(q.changePct) : undefined,
    }
  })
}

export function optionPnl(o: OptionPosition, underlyingPrice?: number): {
  costOrCredit: number
  currentValue?: number
  pnl?: number
} {
  const mult = o.contracts * 100
  const costOrCredit = round2(o.premium * mult * (o.side === "long" ? -1 : 1))
  if (o.status === "closed" && o.closePremium != null) {
    const close = o.closePremium * mult * (o.side === "long" ? 1 : -1)
    return { costOrCredit, pnl: round2(close + costOrCredit) }
  }
  if (underlyingPrice == null) return { costOrCredit }
  // crude intrinsic-value mark for open positions (no free live option quotes
  // for arbitrary personal positions; labeled as intrinsic in the UI)
  const intrinsic =
    o.type === "call"
      ? Math.max(underlyingPrice - o.strike, 0)
      : Math.max(o.strike - underlyingPrice, 0)
  const currentValue = round2(intrinsic * mult * (o.side === "long" ? 1 : -1))
  return { costOrCredit, currentValue, pnl: round2(currentValue + costOrCredit) }
}

export function summarize(
  positions: Position[],
  data: PortfolioData,
): PortfolioSummary {
  const open = positions.filter((p) => p.quantity > 0)
  const totalValue = sum(open.map((p) => p.marketValue ?? 0))
  const totalCost = sum(open.map((p) => p.costBasis))
  const totalUnrealized = sum(open.map((p) => p.unrealizedPnl ?? 0))
  const totalRealized = sum(positions.map((p) => p.realizedPnl))

  const weightedDay = open.reduce(
    (acc, p) => {
      if (p.marketValue != null && p.dayChangePct != null) {
        acc.value += p.marketValue
        acc.weighted += p.marketValue * p.dayChangePct
      }
      return acc
    },
    { value: 0, weighted: 0 },
  )

  return {
    totalValue: round2(totalValue),
    totalCost: round2(totalCost),
    totalUnrealized: round2(totalUnrealized),
    totalRealized: round2(totalRealized),
    dayChangePct:
      weightedDay.value > 0 ? round2(weightedDay.weighted / weightedDay.value) : undefined,
    bySubPortfolio: data.subPortfolios.map((sp) => {
      const ps = positions.filter((p) => p.subPortfolioId === sp.id)
      return {
        id: sp.id,
        name: sp.name,
        value: round2(sum(ps.map((p) => (p.quantity > 0 ? (p.marketValue ?? 0) : 0)))),
        unrealized: round2(sum(ps.map((p) => p.unrealizedPnl ?? 0))),
        realized: round2(sum(ps.map((p) => p.realizedPnl))),
      }
    }),
  }
}

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0)
const round2 = (n: number) => Math.round(n * 100) / 100
const round4 = (n: number) => Math.round(n * 10000) / 10000
