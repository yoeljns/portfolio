import { NextResponse } from "next/server"
import { z } from "zod"
import {
  getTrades,
  saveTrades,
  getPortfolioData,
  savePortfolioData,
} from "@/lib/portfolio/store"
import type { OptionPosition, Trade } from "@/lib/types"

export const dynamic = "force-dynamic"

const importSchema = z.object({
  subPortfolioId: z.string(),
  trades: z.array(
    z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      ticker: z.string().min(1),
      side: z.enum(["buy", "sell"]),
      quantity: z.number().positive(),
      price: z.number().nonnegative(),
      note: z.string().optional(),
    }),
  ),
  options: z
    .array(
      z.object({
        underlying: z.string(),
        type: z.enum(["call", "put"]),
        side: z.enum(["long", "short"]),
        strike: z.number().positive(),
        expiry: z.string(),
        contracts: z.number().positive(),
        premium: z.number().nonnegative(),
        openDate: z.string(),
      }),
    )
    .default([]),
})

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const parsed = importSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid import payload", issues: parsed.error.issues.slice(0, 5) },
      { status: 400 },
    )
  }
  const { subPortfolioId, trades: draftTrades, options: draftOptions } = parsed.data

  const existing = await getTrades()
  const seen = new Set(
    existing.map((t) => `${t.date}|${t.ticker}|${t.side}|${t.quantity}|${t.price}`),
  )
  const toAdd: Trade[] = []
  let skipped = 0
  for (const d of draftTrades) {
    const key = `${d.date}|${d.ticker.toUpperCase()}|${d.side}|${d.quantity}|${d.price}`
    if (seen.has(key)) {
      skipped++
      continue
    }
    seen.add(key)
    toAdd.push({
      ...d,
      ticker: d.ticker.toUpperCase(),
      subPortfolioId,
      id: crypto.randomUUID(),
      note: d.note ?? "CSV import",
    })
  }
  if (toAdd.length) await saveTrades([...existing, ...toAdd])

  let optionsAdded = 0
  if (draftOptions.length) {
    const data = await getPortfolioData()
    const optSeen = new Set(
      data.options.map(
        (o) => `${o.underlying}|${o.type}|${o.side}|${o.strike}|${o.expiry}|${o.contracts}|${o.openDate}`,
      ),
    )
    for (const d of draftOptions) {
      const key = `${d.underlying.toUpperCase()}|${d.type}|${d.side}|${d.strike}|${d.expiry}|${d.contracts}|${d.openDate}`
      if (optSeen.has(key)) continue
      optSeen.add(key)
      const pos: OptionPosition = {
        ...d,
        underlying: d.underlying.toUpperCase(),
        id: crypto.randomUUID(),
        status: "open",
        subPortfolioId,
        note: "CSV import",
      }
      data.options.push(pos)
      optionsAdded++
    }
    if (optionsAdded) await savePortfolioData(data)
  }

  return NextResponse.json({
    ok: true,
    imported: toAdd.length,
    optionsImported: optionsAdded,
    skipped,
  })
}
