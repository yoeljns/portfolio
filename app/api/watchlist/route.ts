import { NextResponse } from "next/server"
import { getWatchlist, saveWatchlist } from "@/lib/portfolio/watchlist"
import { watchlistItemSchema } from "@/lib/types"

export const dynamic = "force-dynamic"

export async function GET() {
  return NextResponse.json({ items: await getWatchlist() })
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const parsed = watchlistItemSchema.omit({ addedAt: true }).safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid item" }, { status: 400 })
  }
  const items = await getWatchlist()
  const ticker = parsed.data.ticker.toUpperCase()
  if (items.some((i) => i.ticker === ticker)) {
    return NextResponse.json({ error: `${ticker} already watched` }, { status: 409 })
  }
  if (items.length >= 30) {
    return NextResponse.json({ error: "Watchlist is capped at 30" }, { status: 400 })
  }
  items.push({ ...parsed.data, ticker, addedAt: new Date().toISOString() })
  await saveWatchlist(items)
  return NextResponse.json({ ok: true })
}

export async function PATCH(req: Request) {
  const body = await req.json().catch(() => null)
  const ticker = String(body?.ticker ?? "").toUpperCase()
  const items = await getWatchlist()
  const item = items.find((i) => i.ticker === ticker)
  if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 })
  if ("note" in body) item.note = body.note || undefined
  if ("targetPrice" in body) {
    const t = Number(body.targetPrice)
    item.targetPrice = Number.isFinite(t) && t > 0 ? t : undefined
  }
  await saveWatchlist(items)
  return NextResponse.json({ ok: true })
}

export async function DELETE(req: Request) {
  const url = new URL(req.url)
  const ticker = (url.searchParams.get("ticker") ?? "").toUpperCase()
  const items = await getWatchlist()
  const next = items.filter((i) => i.ticker !== ticker)
  if (next.length === items.length) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }
  await saveWatchlist(next)
  return NextResponse.json({ ok: true })
}
