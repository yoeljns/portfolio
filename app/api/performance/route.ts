import { NextResponse } from "next/server"
import { readJson, paths } from "@/lib/blob"
import { getTrades } from "@/lib/portfolio/store"
import { computePerformance, type PerfHistory } from "@/lib/performance"

export const dynamic = "force-dynamic"

export async function GET() {
  const [doc, trades] = await Promise.all([
    readJson<PerfHistory>(paths.perfHistory),
    getTrades().catch(() => []),
  ])
  const points = doc?.points ?? []
  return NextResponse.json({
    points: points.length,
    stats: computePerformance(points, trades),
  })
}
