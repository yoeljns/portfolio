import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { RegenerateAllButton } from "@/components/regenerate-all-button"
import { AlertsPanel } from "@/components/alerts-panel"
import { OnboardingChecklist } from "@/components/onboarding-checklist"
import { listReportDates, readJson, paths } from "@/lib/blob"
import { getStatus } from "@/lib/llm/generate"
import { REPORT_KINDS, REPORT_LABELS, reportDate, type ReportKind } from "@/lib/config"
import type { MarketSnapshot } from "@/lib/types"
import { ArrowRight, CheckCircle2, XCircle, CircleDashed } from "lucide-react"

export const dynamic = "force-dynamic"

const reportHrefs: Record<ReportKind, string> = {
  macro: "/macro",
  pulse: "/pulse",
  options: "/options",
  technicals: "/technicals",
  news: "/news",
  protect: "/protect",
}

export default async function DashboardPage() {
  const today = reportDate()
  const dates = await listReportDates()
  const latest = dates[0]
  const [status, snap] = await Promise.all([
    getStatus(latest ?? today),
    latest ? readJson<MarketSnapshot>(paths.snapshot(latest)) : null,
  ])
  const summary = snap?.portfolio?.summary

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            {latest ? `Latest reports: ${latest}` : "No reports generated yet"}
            {latest === today ? " (today)" : ""}
          </p>
        </div>
        <RegenerateAllButton />
      </div>

      <OnboardingChecklist />

      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Portfolio Value" value={usd(summary.totalValue)} />
          <Stat label="Unrealized P&L" value={usd(summary.totalUnrealized)} tone={summary.totalUnrealized} />
          <Stat
            label="Realized P&L"
            value={usd(summary.totalRealized + (summary.optionsRealized ?? 0))}
            tone={summary.totalRealized + (summary.optionsRealized ?? 0)}
          />
          <Stat
            label="Day Change"
            value={summary.dayChangePct != null ? `${summary.dayChangePct.toFixed(2)}%` : "—"}
            tone={summary.dayChangePct}
          />
        </div>
      )}

      <AlertsPanel />

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {REPORT_KINDS.map((kind) => {
          const step = status?.steps?.[kind]
          return (
            <Link key={kind} href={reportHrefs[kind]}>
              <Card className="transition-colors hover:bg-muted/40">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center justify-between text-base">
                    {REPORT_LABELS[kind]}
                    <ArrowRight className="h-4 w-4 text-muted-foreground" />
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <StatusBadge step={step} />
                </CardContent>
              </Card>
            </Link>
          )
        })}
      </div>

      {snap?.sources && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Data Source Health ({snap.date})</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {Object.entries(snap.sources).map(([name, s]) => (
              <Badge
                key={name}
                variant="outline"
                className={s.ok ? "border-emerald-500/40 text-emerald-500" : "border-red-500/40 text-red-500"}
                title={s.error}
              >
                {name}
              </Badge>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function StatusBadge({ step }: { step?: string }) {
  if (step === "done")
    return (
      <span className="flex items-center gap-1.5 text-xs text-emerald-500">
        <CheckCircle2 className="h-3.5 w-3.5" /> Generated
      </span>
    )
  if (step?.startsWith("error"))
    return (
      <span className="flex items-center gap-1.5 text-xs text-red-500" title={step}>
        <XCircle className="h-3.5 w-3.5" /> Failed
      </span>
    )
  if (step === "running")
    return (
      <span className="flex items-center gap-1.5 text-xs text-yellow-500">
        <CircleDashed className="h-3.5 w-3.5 animate-spin" /> Running
      </span>
    )
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <CircleDashed className="h-3.5 w-3.5" /> Not generated
    </span>
  )
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: number }) {
  const cls = tone == null ? "" : tone > 0 ? "text-emerald-500" : tone < 0 ? "text-red-500" : ""
  return (
    <Card>
      <CardContent className="pt-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`text-xl font-semibold ${cls}`}>{value}</p>
      </CardContent>
    </Card>
  )
}

function usd(n: number): string {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })
}
