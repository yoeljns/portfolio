import { NextResponse } from "next/server"
import {
  getPortfolioData,
  updatePortfolioData,
  updateTrades,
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
  const position: OptionPosition = {
    ...parsed.data,
    underlying: parsed.data.underlying.toUpperCase(),
    id: crypto.randomUUID(),
    status: "open",
  }
  await updatePortfolioData((data) => {
    data.options.push(position)
    return data
  })
  return NextResponse.json({ ok: true, position })
}

/**
 * PATCH actions on an existing position:
 *  - edit:   replace editable fields
 *  - close:  set closePremium/closeDate
 *  - roll:   close this leg and open a linked new one
 *  - assign: short option assignment → creates the resulting stock trade
 * close/roll/assign are rejected on non-open positions (idempotency guard).
 */
export async function PATCH(req: Request) {
  const body = await req.json().catch(() => null)
  const { id, action } = body ?? {}
  if (!id || !action) {
    return NextResponse.json({ error: "id and action required" }, { status: 400 })
  }

  let result: { status: number; payload: unknown } = {
    status: 500,
    payload: { error: "unhandled" },
  }
  // The trade created by assignment gets a deterministic id derived from the
  // position, so a retry after a partial failure can never book it twice.
  let assignmentTrade: Trade | null = null

  await updatePortfolioData(async (data) => {
    const pos = data.options.find((o) => o.id === id)
    if (!pos) {
      result = { status: 404, payload: { error: "Not found" } }
      return null
    }
    // Idempotency guard. Exception: retrying "assign" on a position already
    // closed BY assignment re-runs the (idempotent) trade reconciliation, so a
    // partial failure between the two document writes is always recoverable.
    const isAssignRetry =
      action === "assign" && pos.status === "closed" && Boolean(pos.assignedTradeId)
    if (
      ["close", "roll", "assign"].includes(action) &&
      pos.status !== "open" &&
      !isAssignRetry
    ) {
      result = {
        status: 409,
        payload: { error: `Position is ${pos.status}, not open` },
      }
      return null
    }

    if (action === "edit") {
      const editable = optionPositionSchema
        .omit({ id: true, status: true })
        .partial()
        .safeParse(body.fields ?? {})
      if (!editable.success) {
        result = { status: 400, payload: { error: "Invalid fields" } }
        return null
      }
      Object.assign(pos, editable.data, {
        underlying: (editable.data.underlying ?? pos.underlying).toUpperCase(),
      })
      result = { status: 200, payload: { ok: true, position: pos } }
      return data
    }

    if (action === "close") {
      const closePremium = Number(body.closePremium)
      if (!Number.isFinite(closePremium) || closePremium < 0) {
        result = { status: 400, payload: { error: "closePremium required" } }
        return null
      }
      pos.status = "closed"
      pos.closePremium = closePremium
      pos.closeDate = typeof body.closeDate === "string" ? body.closeDate : today()
      result = { status: 200, payload: { ok: true, position: pos } }
      return data
    }

    if (action === "roll") {
      const newLeg = optionPositionSchema
        .omit({ id: true, status: true })
        .safeParse(body.newLeg)
      const closePremium = Number(body.closePremium)
      if (!newLeg.success || !Number.isFinite(closePremium)) {
        result = {
          status: 400,
          payload: { error: "closePremium and newLeg required for roll" },
        }
        return null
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
      result = { status: 200, payload: { ok: true, closed: pos, opened: rolled } }
      return data
    }

    if (action === "assign") {
      if (pos.side !== "short") {
        result = {
          status: 400,
          payload: { error: "Only short options can be assigned" },
        }
        return null
      }
      const subPortfolioId =
        body.subPortfolioId ?? pos.subPortfolioId ?? data.subPortfolios[0]?.id
      if (
        typeof subPortfolioId !== "string" ||
        !data.subPortfolios.some((sp) => sp.id === subPortfolioId)
      ) {
        result = { status: 400, payload: { error: "Valid subPortfolioId required" } }
        return null
      }
      const date = typeof body.date === "string" ? body.date : today()
      // CSP assignment → forced BUY at strike; CC assignment → forced SELL at strike
      assignmentTrade = {
        id: `assign-${pos.id}`,
        ticker: pos.underlying.toUpperCase(),
        subPortfolioId,
        side: pos.type === "put" ? "buy" : "sell",
        quantity: pos.contracts * 100,
        price: pos.strike,
        date,
        note: `Assignment of ${pos.side} ${pos.underlying} ${pos.strike}${pos.type === "call" ? "C" : "P"} ${pos.expiry}`,
      }
      pos.status = "closed"
      pos.closePremium = 0 // premium already accounted at open; shares move at strike
      pos.closeDate = date
      pos.assignedTradeId = assignmentTrade.id
      result = { status: 200, payload: { ok: true, position: pos, trade: assignmentTrade } }
      return data
    }

    result = { status: 400, payload: { error: `Unknown action ${action}` } }
    return null
  })

  if (assignmentTrade) {
    const trade = assignmentTrade as Trade
    await updateTrades((trades) =>
      trades.some((t) => t.id === trade.id) ? null : [...trades, trade],
    )
  }

  return NextResponse.json(result.payload as any, { status: result.status })
}

export async function DELETE(req: Request) {
  const url = new URL(req.url)
  const id = url.searchParams.get("id")
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 })
  let found = false
  await updatePortfolioData((data) => {
    const before = data.options.length
    data.options = data.options.filter((o) => o.id !== id)
    found = data.options.length < before
    return found ? data : null
  })
  if (!found) return NextResponse.json({ error: "Not found" }, { status: 404 })
  return NextResponse.json({ ok: true })
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}
