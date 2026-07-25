import { NextResponse } from "next/server"
import {
  getPortfolioData,
  savePortfolioData,
  getTrades,
  saveTrades,
} from "@/lib/portfolio/store"
import { optionPositionSchema, type OptionPosition, type Trade } from "@/lib/types"

export const dynamic = "force-dynamic"

export async function GET() {
  const data = await getPortfolioData()
  return NextResponse.json({ options: data.options })
}

/** Create a new option position (single leg; strategy fields optional). */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const parsed = optionPositionSchema
    .omit({ id: true, status: true })
    .safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid option position", issues: parsed.error.issues },
      { status: 400 },
    )
  }
  const data = await getPortfolioData()
  const position: OptionPosition = {
    ...parsed.data,
    underlying: parsed.data.underlying.toUpperCase(),
    id: crypto.randomUUID(),
    status: "open",
  }
  data.options.push(position)
  await savePortfolioData(data)
  return NextResponse.json({ ok: true, position })
}

/**
 * PATCH actions on an existing position:
 *  - edit:   replace editable fields
 *  - close:  set closePremium/closeDate
 *  - roll:   close this leg and open a linked new one
 *  - assign: short option assignment → creates the resulting stock trade
 */
export async function PATCH(req: Request) {
  const body = await req.json().catch(() => null)
  const { id, action } = body ?? {}
  if (!id || !action) {
    return NextResponse.json({ error: "id and action required" }, { status: 400 })
  }
  const data = await getPortfolioData()
  const pos = data.options.find((o) => o.id === id)
  if (!pos) return NextResponse.json({ error: "Not found" }, { status: 404 })

  if (action === "edit") {
    const editable = optionPositionSchema
      .omit({ id: true, status: true })
      .partial()
      .safeParse(body.fields ?? {})
    if (!editable.success) {
      return NextResponse.json({ error: "Invalid fields" }, { status: 400 })
    }
    Object.assign(pos, editable.data, {
      underlying: (editable.data.underlying ?? pos.underlying).toUpperCase(),
    })
    await savePortfolioData(data)
    return NextResponse.json({ ok: true, position: pos })
  }

  if (action === "close") {
    const closePremium = Number(body.closePremium)
    if (!Number.isFinite(closePremium) || closePremium < 0) {
      return NextResponse.json({ error: "closePremium required" }, { status: 400 })
    }
    pos.status = "closed"
    pos.closePremium = closePremium
    pos.closeDate = typeof body.closeDate === "string" ? body.closeDate : today()
    await savePortfolioData(data)
    return NextResponse.json({ ok: true, position: pos })
  }

  if (action === "roll") {
    const newLeg = optionPositionSchema
      .omit({ id: true, status: true })
      .safeParse(body.newLeg)
    const closePremium = Number(body.closePremium)
    if (!newLeg.success || !Number.isFinite(closePremium)) {
      return NextResponse.json(
        { error: "closePremium and newLeg required for roll" },
        { status: 400 },
      )
    }
    const rolled: OptionPosition = {
      ...newLeg.data,
      underlying: newLeg.data.underlying.toUpperCase(),
      id: crypto.randomUUID(),
      status: "open",
      strategyId: newLeg.data.strategyId ?? pos.strategyId,
    }
    pos.status = "closed"
    pos.closePremium = closePremium
    pos.closeDate = typeof body.closeDate === "string" ? body.closeDate : today()
    pos.rolledToId = rolled.id
    data.options.push(rolled)
    await savePortfolioData(data)
    return NextResponse.json({ ok: true, closed: pos, opened: rolled })
  }

  if (action === "assign") {
    if (pos.side !== "short") {
      return NextResponse.json(
        { error: "Only short options can be assigned" },
        { status: 400 },
      )
    }
    const subPortfolioId =
      body.subPortfolioId ?? pos.subPortfolioId ?? data.subPortfolios[0]?.id
    if (!subPortfolioId) {
      return NextResponse.json({ error: "subPortfolioId required" }, { status: 400 })
    }
    const date = typeof body.date === "string" ? body.date : today()
    // CSP assignment → forced BUY at strike; CC assignment → forced SELL at strike
    const trade: Trade = {
      id: crypto.randomUUID(),
      ticker: pos.underlying.toUpperCase(),
      subPortfolioId,
      side: pos.type === "put" ? "buy" : "sell",
      quantity: pos.contracts * 100,
      price: pos.strike,
      date,
      note: `Assignment of ${pos.side} ${pos.underlying} ${pos.strike}${pos.type === "call" ? "C" : "P"} ${pos.expiry}`,
    }
    const trades = await getTrades()
    trades.push(trade)
    await saveTrades(trades)

    pos.status = "closed"
    pos.closePremium = 0 // option expires worthless-to-holder via assignment
    pos.closeDate = date
    pos.assignedTradeId = trade.id
    await savePortfolioData(data)
    return NextResponse.json({ ok: true, position: pos, trade })
  }

  return NextResponse.json({ error: `Unknown action ${action}` }, { status: 400 })
}

export async function DELETE(req: Request) {
  const url = new URL(req.url)
  const id = url.searchParams.get("id")
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 })
  const data = await getPortfolioData()
  const before = data.options.length
  data.options = data.options.filter((o) => o.id !== id)
  if (data.options.length === before) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }
  await savePortfolioData(data)
  return NextResponse.json({ ok: true })
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}
