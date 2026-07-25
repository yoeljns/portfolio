import { readJson, writeJson, paths } from "@/lib/blob"
import { REPORT_KINDS, REPORT_LABELS, type ReportKind } from "@/lib/config"
import type { AppSettings, ReportEnvelope } from "@/lib/types"
import type { AlertsDoc } from "./alerts"

/**
 * Morning email digest via the Resend REST API (plain fetch, no SDK).
 * Entirely optional: silently skipped when RESEND_API_KEY/ALERT_EMAIL are
 * unset or the emailDigest setting is off. Double-send guarded per date.
 */

const SEVERITY_COLOR: Record<string, string> = {
  critical: "#ef4444",
  warning: "#eab308",
  info: "#38bdf8",
}

function appUrl(): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "")
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return ""
}

export async function sendDigest(date: string): Promise<"sent" | "skipped"> {
  const key = process.env.RESEND_API_KEY
  const to = process.env.ALERT_EMAIL
  if (!key || !to) return "skipped"

  const settings = (await readJson<AppSettings>(paths.settings)) ?? {}
  if (settings.emailDigest === false) return "skipped"

  // Hard requirement: without the alerts doc the digest would falsely say
  // "no alerts today". Throwing records error status so cron retries later.
  const alertsDoc = await readJson<AlertsDoc>(paths.alerts(date))
  if (!alertsDoc) throw new Error("No alerts doc for date — run alerts step first")
  if (alertsDoc.emailSentAt) return "skipped" // already sent for this date

  // Collect report headlines
  const reports: { kind: ReportKind; headline: string; bottomLine?: string }[] = []
  for (const kind of REPORT_KINDS) {
    const env = await readJson<ReportEnvelope<any>>(paths.report(date, kind))
    if (!env?.data) continue
    const d = env.data
    reports.push({
      kind,
      headline: d.headline ?? d.topStory ?? "",
      bottomLine: d.bottomLine ?? d.overallNarrative ?? d.whatItMeansForYou,
    })
  }

  const alerts = alertsDoc.alerts
  const url = appUrl()

  const alertRows = alerts.length
    ? alerts
        .map(
          (a) => `<tr>
            <td style="padding:6px 10px;border-bottom:1px solid #27272a;">
              <span style="color:${SEVERITY_COLOR[a.severity]};font-weight:600;text-transform:uppercase;font-size:11px;">${a.severity}</span>
            </td>
            <td style="padding:6px 10px;border-bottom:1px solid #27272a;">
              <div style="font-weight:600;">${escapeHtml(a.title)}</div>
              <div style="color:#a1a1aa;font-size:13px;">${escapeHtml(a.detail)}</div>
            </td>
          </tr>`,
        )
        .join("")
    : `<tr><td style="padding:6px 10px;color:#a1a1aa;">No alerts today — nothing tripped the rules.</td></tr>`

  const reportRows = reports
    .map(
      (r) => `<tr>
        <td style="padding:6px 10px;border-bottom:1px solid #27272a;">
          <div style="font-weight:600;">${REPORT_LABELS[r.kind]}</div>
          <div style="font-size:13px;">${escapeHtml(truncate(r.headline, 160))}</div>
          ${r.bottomLine ? `<div style="color:#a1a1aa;font-size:13px;margin-top:2px;">${escapeHtml(truncate(r.bottomLine, 220))}</div>` : ""}
        </td>
      </tr>`,
    )
    .join("")

  const html = `
  <div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;background:#09090b;color:#fafafa;padding:24px;border-radius:12px;max-width:640px;margin:0 auto;">
    <h1 style="font-size:18px;margin:0 0 4px;">Invest Intel — Morning Brief</h1>
    <p style="color:#a1a1aa;margin:0 0 16px;font-size:13px;">${date} · AI-generated from live data · not financial advice</p>
    <h2 style="font-size:14px;margin:16px 0 6px;">Alerts</h2>
    <table style="width:100%;border-collapse:collapse;">${alertRows}</table>
    <h2 style="font-size:14px;margin:20px 0 6px;">Today's Reports</h2>
    <table style="width:100%;border-collapse:collapse;">${reportRows}</table>
    ${url ? `<p style="margin-top:20px;"><a href="${url}" style="color:#38bdf8;">Open the full dashboard →</a></p>` : ""}
  </div>`

  const criticalCount = alerts.filter((a) => a.severity === "critical").length
  const subject = criticalCount
    ? `🔴 Invest Intel ${date}: ${criticalCount} critical alert${criticalCount > 1 ? "s" : ""}`
    : alerts.length
      ? `Invest Intel ${date}: ${alerts.length} alert${alerts.length > 1 ? "s" : ""}`
      : `Invest Intel ${date}: morning brief`

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.ALERT_FROM ?? "Invest Intel <onboarding@resend.dev>",
      to: [to],
      subject,
      html,
    }),
  })
  if (!res.ok) {
    const body = await res.text().catch(() => "")
    throw new Error(`Resend ${res.status}: ${body.slice(0, 200)}`)
  }

  alertsDoc.emailSentAt = new Date().toISOString()
  await writeJson(paths.alerts(date), alertsDoc)
  await writeJson(paths.alertsLatest, alertsDoc)
  return "sent"
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s
}
