import { NextResponse } from "next/server"
import { getReport } from "@/lib/llm/generate"
import { REPORT_KINDS, type ReportKind } from "@/lib/config"

export const dynamic = "force-dynamic"

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ date: string; report: string }> },
) {
  const { date, report } = await params
  if (!REPORT_KINDS.includes(report as ReportKind)) {
    return NextResponse.json({ error: "Unknown report" }, { status: 400 })
  }
  const envelope = await getReport(report as ReportKind, date)
  if (!envelope) return NextResponse.json({ error: "Not found" }, { status: 404 })
  return NextResponse.json(envelope)
}
