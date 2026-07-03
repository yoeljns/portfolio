import { NextResponse } from "next/server"
import { buildSnapshot } from "@/lib/data/snapshot"

export const maxDuration = 300
export const dynamic = "force-dynamic"

/** Dev/preview-only inspection of the raw data layer. */
export async function GET(req: Request) {
  const url = new URL(req.url)
  const allowed =
    process.env.NODE_ENV !== "production" ||
    (process.env.CRON_SECRET &&
      req.headers.get("authorization") === `Bearer ${process.env.CRON_SECRET}`)
  if (!allowed) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }
  const snap = await buildSnapshot()
  if (url.searchParams.get("full") === "1") {
    return NextResponse.json(snap)
  }
  // compact view: source health + section sizes
  return NextResponse.json({
    date: snap.date,
    sources: snap.sources,
    counts: {
      indices: snap.indices.length,
      sectors: snap.sectors.length,
      holdingsTech: snap.holdingsTech.length,
      news: snap.news.length,
      gexStrikes: snap.gex?.byStrike.length ?? 0,
      fredSeries: Object.keys(snap.fred).length,
      calendar: snap.calendar.length,
    },
    vix: snap.vix,
    fearGreed: snap.fearGreed,
    ratePath: snap.ratePath,
    gexSummary: snap.gex
      ? {
          spot: snap.gex.spot,
          totalGexBn: snap.gex.totalGexBn,
          flipPoint: snap.gex.flipPoint,
          regime: snap.gex.regime,
          putCallOiRatio: snap.gex.putCallOiRatio,
        }
      : null,
    breadth: snap.breadth,
    portfolioSummary: snap.portfolio?.summary ?? null,
  })
}
