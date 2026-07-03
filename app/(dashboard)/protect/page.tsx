import { loadReportPage, ReportHeader, EmptyReport } from "@/components/report-shell"
import { SectionCard } from "@/components/section-card"
import { Glossary, Disclaimers } from "@/components/glossary"
import { Badge } from "@/components/ui/badge"
import { RiskGauge } from "@/components/charts"
import type { ProtectReport } from "@/lib/llm/schemas"

export const dynamic = "force-dynamic"

const severityColor: Record<string, string> = {
  low: "bg-emerald-500/15 text-emerald-500",
  medium: "bg-yellow-500/15 text-yellow-600",
  high: "bg-red-500/15 text-red-500",
}

const levelStyle: Record<string, string> = {
  conservative: "border-emerald-500/40",
  moderate: "border-yellow-500/40",
  aggressive: "border-red-500/40",
}

export default async function ProtectPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>
}) {
  const { envelope, date, dates } = await loadReportPage<ProtectReport>("protect", searchParams)
  const r = envelope?.data

  return (
    <div className="space-y-4">
      <ReportHeader kind="protect" date={date} dates={dates} generatedAt={envelope?.generatedAt} />
      {!r ? (
        <EmptyReport kind="protect" date={date} />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            <SectionCard title="Portfolio Risk" className="lg:col-span-1">
              <RiskGauge score={r.riskScore} level={r.riskLevel} />
            </SectionCard>
            <SectionCard title={r.headline} className="lg:col-span-2" explainText={r.bottomLine}>
              <p className="font-medium">{r.bottomLine}</p>
            </SectionCard>
          </div>

          <SectionCard
            title="Risk Factors"
            explainText={r.riskFactors.map((f) => `${f.factor}: ${f.note}`).join(" ")}
          >
            <div className="space-y-2">
              {r.riskFactors.map((f, i) => (
                <div key={i} className="flex items-start gap-2">
                  <Badge className={`${severityColor[f.severity]} border-0 uppercase`}>
                    {f.severity}
                  </Badge>
                  <div>
                    <span className="font-medium">{f.factor}</span>
                    <p className="text-xs text-muted-foreground">{f.note}</p>
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>

          {r.eventRisks.length > 0 && (
            <SectionCard title="Event Risks">
              <div className="space-y-2">
                {r.eventRisks.map((e, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <Badge variant="outline" className="shrink-0 font-mono">
                      {e.date}
                    </Badge>
                    <div>
                      <span className="font-medium">{e.event}</span>
                      <p className="text-xs text-muted-foreground">{e.exposure}</p>
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}

          <div className="grid gap-4 lg:grid-cols-3">
            {r.hedgePlans.map((p, i) => (
              <div
                key={i}
                className={`rounded-xl border-2 p-4 ${levelStyle[p.level] ?? ""}`}
              >
                <h3 className="mb-1 font-semibold capitalize">{p.level}</h3>
                <p className="mb-3 text-sm text-muted-foreground">{p.summary}</p>
                <div className="space-y-2">
                  {p.instruments.map((ins, j) => (
                    <div key={j} className="rounded-lg bg-muted/50 p-2.5 text-xs">
                      <div className="font-medium">{ins.instrument}</div>
                      <div className="text-muted-foreground">
                        {ins.action} · {ins.sizing}
                      </div>
                      <div className="mt-1 text-muted-foreground">{ins.rationale}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 space-y-1 border-t pt-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">At S&P −5%</span>
                    <span>{p.estProtectionAtMinus5Pct}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">At S&P −10%</span>
                    <span>{p.estProtectionAtMinus10Pct}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Est. cost</span>
                    <span>{p.estCostPct}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <Glossary items={r.glossary} />
          <Disclaimers items={r.disclaimers} />
        </>
      )}
    </div>
  )
}
