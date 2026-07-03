import { NextResponse } from "next/server"
import { getPortfolioData, savePortfolioData } from "@/lib/portfolio/store"
import { portfolioDataSchema } from "@/lib/types"

export const dynamic = "force-dynamic"

export async function GET() {
  return NextResponse.json(await getPortfolioData())
}

export async function PUT(req: Request) {
  const body = await req.json().catch(() => null)
  const parsed = portfolioDataSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid portfolio data", issues: parsed.error.issues },
      { status: 400 },
    )
  }
  await savePortfolioData(parsed.data)
  return NextResponse.json({ ok: true })
}
