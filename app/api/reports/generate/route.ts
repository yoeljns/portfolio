import { NextResponse } from "next/server"
import { generateReport } from "@/lib/llm/generate"
import { REPORT_KINDS, reportDate, type ReportKind } from "@/lib/config"

export const maxDuration = 300
export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  const kind = body.report as ReportKind
  if (!REPORT_KINDS.includes(kind)) {
    return NextResponse.json({ error: `Unknown report: ${kind}` }, { status: 400 })
  }
  const date = typeof body.date === "string" ? body.date : reportDate()
  try {
    const envelope = await generateReport(kind, date, {
      forceSnapshot: body.forceSnapshot === true,
    })
    return NextResponse.json({ ok: true, generatedAt: envelope.generatedAt })
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    )
  }
}
