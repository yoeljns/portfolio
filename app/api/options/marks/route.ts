import { NextResponse } from "next/server"
import { getPortfolioData } from "@/lib/portfolio/store"
import { getChains, positionKeysByUnderlying } from "@/lib/data/chains"
import { markPositions } from "@/lib/options/marks"
import { rollupGreeks } from "@/lib/options/greeks"
import { computeIncome, realizedOptionsPnl } from "@/lib/options/income"

export const dynamic = "force-dynamic"
export const maxDuration = 60

/** Live option marks + portfolio greeks. Client polls this with quotes (15-min). */
export async function GET() {
  const data = await getPortfolioData()
  const open = data.options.filter((o) => o.status === "open")
  const underlyings = [...new Set(open.map((o) => o.underlying.toUpperCase()))]

  const chains = underlyings.length
    ? await getChains(underlyings, {
        keepByTicker: positionKeysByUnderlying(data.options),
      })
    : new Map()
  const spots = new Map<string, number>()
  for (const [t, c] of chains) if (c.spot) spots.set(t, c.spot)

  const marks = markPositions(data.options, chains, spots)
  const greeks = rollupGreeks(data.options, marks, spots)
  const income = computeIncome(data.options)
  const optionsRealized = realizedOptionsPnl(data.options)

  return NextResponse.json({
    marks,
    greeks,
    income,
    optionsRealized,
    fetchedAt: new Date().toISOString(),
  })
}
