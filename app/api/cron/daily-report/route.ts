import { NextResponse, after } from "next/server"
import { isAuthorizedRequest } from "@/lib/auth"
import { reportDate, REPORT_KINDS, type ReportKind } from "@/lib/config"
import { generateReport, getOrBuildSnapshot, getStatus, setStatus } from "@/lib/llm/generate"
import { appendPerfPoint } from "@/lib/performance"
import { runAlertsStep } from "@/lib/alerts"
import { sendDigest } from "@/lib/email"
import { getTrades } from "@/lib/portfolio/store"
import { readJson, paths } from "@/lib/blob"
import type { MarketSnapshot, ReportStatus } from "@/lib/types"

export const maxDuration = 300
export const dynamic = "force-dynamic"

// alerts needs technicals (stop levels); email needs alerts + all reports
const STEPS = ["snapshot", "history", ...REPORT_KINDS, "alerts", "email"] as const
// Leave headroom before maxDuration so a step never gets killed mid-flight.
const DEADLINE_MS = 220_000

/**
 * Daily report orchestrator. Idempotent and resumable: progress is
 * checkpointed to status.json, so if the function times out (or is
 * re-invoked by Vercel cron / the UI), completed steps are skipped.
 * If the deadline approaches, it self-chains one follow-up invocation.
 */
async function run(req: Request): Promise<Response> {
  if (!(await isAuthorizedRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const url = new URL(req.url)
  const date = url.searchParams.get("date") ?? reportDate()
  const force = url.searchParams.get("force") === "1"
  const started = Date.now()

  let status: ReportStatus | null = force ? null : await getStatus(date)
  if (!status || status.date !== date) {
    status = {
      date,
      startedAt: new Date().toISOString(),
      steps: Object.fromEntries(STEPS.map((s) => [s, "pending"])),
    }
  }

  let chained = false
  for (const step of STEPS) {
    if (status.steps[step] === "done") continue

    if (Date.now() - started > DEADLINE_MS) {
      // Out of time: chain a follow-up invocation to finish remaining steps.
      chained = true
      const selfUrl = `${url.origin}${url.pathname}?date=${date}`
      const secret = process.env.CRON_SECRET
      after(async () => {
        try {
          await fetch(selfUrl, {
            headers: secret ? { authorization: `Bearer ${secret}` } : {},
          })
        } catch {
          // next cron run will pick it up
        }
      })
      break
    }

    status.steps[step] = "running"
    await setStatus(status)
    try {
      if (step === "snapshot") {
        await getOrBuildSnapshot(date, force)
      } else if (step === "history") {
        const snap = await readJson<MarketSnapshot>(paths.snapshot(date))
        if (!snap) throw new Error("No snapshot for today — run snapshot step first")
        await appendPerfPoint(date, snap, await getTrades())
      } else if (step === "alerts") {
        await runAlertsStep(date)
      } else if (step === "email") {
        await sendDigest(date)
      } else {
        await generateReport(step as ReportKind, date)
      }
      status.steps[step] = "done"
    } catch (e) {
      status.steps[step] = `error:${e instanceof Error ? e.message : String(e)}`
    }
    await setStatus(status)
  }

  return NextResponse.json(
    { date, steps: status.steps, chained },
    { status: chained ? 202 : 200 },
  )
}

export async function GET(req: Request) {
  return run(req)
}

export async function POST(req: Request) {
  return run(req)
}
