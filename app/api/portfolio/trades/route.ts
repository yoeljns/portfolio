import { NextResponse } from "next/server"
import { getTrades, updateTrades } from "@/lib/portfolio/store"
import { tradeSchema } from "@/lib/types"
import { computePositions } from "@/lib/portfolio/analytics"

export const dynamic = "force-dynamic"

export async function GET() {
  const trades = await getTrades()
  return NextResponse.json({ trades, positions: computePositions(trades) })
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const parsed = tradeSchema.omit({ id: true }).safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid trade", issues: parsed.error.issues },
      { status: 400 },
    )
  }
  const trade = {
    ...parsed.data,
    ticker: parsed.data.ticker.toUpperCase(),
    id: crypto.randomUUID(),
  }
  await updateTrades((trades) => [...trades, trade])
  return NextResponse.json({ ok: true, trade })
}

export async function DELETE(req: Request) {
  const url = new URL(req.url)
  const id = url.searchParams.get("id")
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 })
  let found = false
  await updateTrades((trades) => {
    const next = trades.filter((t) => t.id !== id)
    found = next.length < trades.length
    return found ? next : null
  })
  if (!found) return NextResponse.json({ error: "Not found" }, { status: 404 })
  return NextResponse.json({ ok: true })
}
