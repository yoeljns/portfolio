import { NextResponse } from "next/server"
import { z } from "zod"
import { updateTrades, updatePortfolioData } from "@/lib/portfolio/store"
import { isoDateSchema, tickerSchema, type OptionPosition, type Trade } from "@/lib/types"

export const dynamic = "force-dynamic"

const importSchema = z.object({
  subPortfolioId: z.string(),
  trades: z.array(
    z.object({
      date: isoDateSchema,
      ticker: tickerSchema,
      side: z.enum(["buy", "sell"]),
      quantity: z.number().positive(),
      price: z.number().nonnegative(),
      note: z.string().optional(),
    }),
  ),
  options: z
    .array(
      z.object({
        underlying: tickerSchema,
        type: z.enum(["call", "put"]),
        side: z.enum(["long", "short"]),
        strike: z.number().positive(),
        expiry: isoDateSchema,
        contracts: z.number().int().positive(),
        premium: z.number().nonnegative(),
        openDate: isoDateSchema,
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

  const toAdd: Trade[] = []
  let skipped = 0
  await updateTrades((existing) => {
    const seen = new Set(
      existing.map((t) => `${t.date}|${t.ticker}|${t.side}|${t.quantity}|${t.price}`),
    )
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
    return toAdd.length ? [...existing, ...toAdd] : null
  })

  let optionsAdded = 0
  let optionsClosed = 0
  if (draftOptions.length) {
    // Pair opposite-side rows against open positions of the same contract
    // (existing or created earlier in this import), oldest first: a sell
    // matching an open long is a close, not a new short — and vice versa.
    await updatePortfolioData((data) => {
      const contractKey = (o: {
        underlying: string
        type: string
        strike: number
        expiry: string
      }) => `${o.underlying.toUpperCase()}|${o.type}|${o.strike}|${o.expiry}`
      const dupKey = (d: (typeof draftOptions)[number]) =>
        `${contractKey(d)}|${d.side}|${d.contracts}|${d.openDate}`
      const existingDups = new Set(
        data.options.map((o) =>
          `${contractKey(o)}|${o.side}|${o.contracts}|${o.openDate}`,
        ),
      )

      const sorted = [...draftOptions].sort((a, b) =>
        a.openDate.localeCompare(b.openDate),
      )
      for (const d of sorted) {
        if (existingDups.has(dupKey(d))) continue
        existingDups.add(dupKey(d))
        const oppositeSide = d.side === "long" ? "short" : "long"
        const match = data.options.find(
          (o) =>
            o.status === "open" &&
            o.side === oppositeSide &&
            o.contracts === d.contracts &&
            contractKey(o) === contractKey(d) &&
            o.openDate <= d.openDate,
        )
        if (match) {
          match.status = "closed"
          match.closePremium = d.premium
          match.closeDate = d.openDate
          optionsClosed++
          continue
        }
        data.options.push({
          ...d,
          underlying: d.underlying.toUpperCase(),
          id: crypto.randomUUID(),
          status: "open",
          subPortfolioId,
          note: "CSV import",
        } satisfies OptionPosition)
        optionsAdded++
      }
      return optionsAdded || optionsClosed ? data : null
    })
  }

  return NextResponse.json({
    ok: true,
    imported: toAdd.length,
    optionsImported: optionsAdded,
    optionsClosed,
    skipped,
  })
}
