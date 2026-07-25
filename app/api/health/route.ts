import { NextResponse } from "next/server"
import { writeJson, readJson, paths, listReportDates } from "@/lib/blob"
import { getTrades } from "@/lib/portfolio/store"

export const dynamic = "force-dynamic"

/** Setup health check for the onboarding checklist (auth-gated by middleware). */
export async function GET() {
  const env = {
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
    fred: Boolean(process.env.FRED_API_KEY),
    blobToken: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
    appPassword: Boolean(process.env.APP_PASSWORD),
    cronSecret: Boolean(process.env.CRON_SECRET),
    resend: Boolean(process.env.RESEND_API_KEY && process.env.ALERT_EMAIL),
  }

  let blobWritable = false
  if (env.blobToken) {
    try {
      await writeJson("cache/health.json", { at: new Date().toISOString() })
      blobWritable = (await readJson<{ at: string }>("cache/health.json")) != null
    } catch {
      blobWritable = false
    }
  }

  const [trades, dates] = await Promise.all([
    getTrades().catch(() => []),
    listReportDates().catch(() => [] as string[]),
  ])

  return NextResponse.json({
    env,
    blobWritable,
    hasTrades: trades.length > 0,
    hasReports: dates.length > 0,
    lastReportDate: dates[0] ?? null,
    steps: [
      {
        key: "blob",
        ok: env.blobToken && blobWritable,
        label: "Vercel Blob connected",
        help: "Vercel dashboard → Storage → Create Blob store → connect to this project (sets BLOB_READ_WRITE_TOKEN).",
      },
      {
        key: "anthropic",
        ok: env.anthropic,
        label: "Claude API key set",
        help: "Add ANTHROPIC_API_KEY in Vercel → Settings → Environment Variables (console.anthropic.com).",
      },
      {
        key: "fred",
        ok: env.fred,
        label: "FRED API key set",
        help: "Free key at fred.stlouisfed.org/docs/api/api_key.html → add as FRED_API_KEY.",
      },
      {
        key: "password",
        ok: env.appPassword,
        label: "Login password set",
        help: "Add APP_PASSWORD (and AUTH_SECRET) — until then the app is open to anyone with the URL.",
      },
      {
        key: "cron",
        ok: env.cronSecret,
        label: "Cron secret set",
        help: "Add CRON_SECRET (any random string) so the daily 4:30 AM ET report run is authenticated.",
      },
      {
        key: "trades",
        ok: trades.length > 0,
        label: "Portfolio has trades",
        help: "Add trades on the Portfolio page (Add Trade or Import CSV), or run pnpm seed for sample data.",
      },
      {
        key: "reports",
        ok: dates.length > 0,
        label: "First reports generated",
        help: "Click 'Generate today's reports' on the dashboard (needs the keys above).",
      },
      {
        key: "email",
        ok: env.resend,
        label: "Email digest (optional)",
        help: "Optional: RESEND_API_KEY + ALERT_EMAIL for the morning alert digest (free at resend.com).",
        optional: true,
      },
    ],
  })
}
