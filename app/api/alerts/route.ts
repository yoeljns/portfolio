import { NextResponse } from "next/server"
import { readJson, paths } from "@/lib/blob"
import type { AlertsDoc } from "@/lib/alerts"

export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const url = new URL(req.url)
  const date = url.searchParams.get("date")
  const doc = await readJson<AlertsDoc>(date ? paths.alerts(date) : paths.alertsLatest)
  return NextResponse.json(doc ?? { date: date ?? null, alerts: [] })
}
