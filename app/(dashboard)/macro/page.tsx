import { loadReportPage, ReportHeader, EmptyReport } from "@/components/report-shell"
import { SectionCard } from "@/components/section-card"
import { Glossary, Disclaimers } from "@/components/glossary"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import type { MacroReport } from "@/lib/llm/schemas"

export const dynamic = "force-dynamic"

const statusColor: Record<string, string> = {
  good: "bg-emerald-500/15 text-emerald-500",
  neutral: "bg-yellow-500/15 text-yellow-600",
  warning: "bg-red-500/15 text-red-500",
  ok: "bg-emerald-500/15 text-emerald-500",
  watch: "bg-yellow-500/15 text-yellow-600",
  alert: "bg-red-500/15 text-red-500",
  positive: "bg-emerald-500/15 text-emerald-500",
  negative: "bg-red-500/15 text-red-500",
  mixed: "bg-yellow-500/15 text-yellow-600",
}

export default async function MacroPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>
}) {
  const { envelope, date, dates } = await loadReportPage<MacroReport>("macro", searchParams)
  const r = envelope?.data

  return (
    <div className="space-y-4">
      <ReportHeader kind="macro" date={date} dates={dates} generatedAt={envelope?.generatedAt} />
      {!r ? (
        <EmptyReport kind="macro" date={date} />
      ) : (
        <>
          <SectionCard title="Today's Top Story" explainText={r.topStory}>
            <p className="text-base leading-relaxed">{r.topStory}</p>
          </SectionCard>

          <SectionCard title="Yesterday's Story" explainText={r.dayStory}>
            <p>{r.dayStory}</p>
          </SectionCard>

          {r.upcomingData.map((u, i) => (
            <SectionCard
              key={i}
              title={`Upcoming: ${u.event} (${u.date})`}
              explainText={u.scenarios.map((s) => `${s.case}: ${s.marketReaction}`).join(" ")}
            >
              {u.consensus && (
                <p className="text-muted-foreground">Consensus: {u.consensus}</p>
              )}
              <div className="grid gap-3 md:grid-cols-3">
                {u.scenarios.map((s, j) => (
                  <div key={j} className="rounded-lg border p-3">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="font-medium">{s.case}</span>
                      <Badge variant="secondary">{s.probabilityPct}%</Badge>
                    </div>
                    <Progress value={s.probabilityPct} className="mb-2 h-1.5" />
                    <p className="text-xs text-muted-foreground">{s.marketReaction}</p>
                  </div>
                ))}
              </div>
            </SectionCard>
          ))}

          <SectionCard
            title="Key Indicators"
            explainText={r.keyIndicators.map((k) => `${k.name}: ${k.value}. ${k.interpretation}`).join(" ")}
          >
            <div className="grid gap-3 md:grid-cols-2">
              {r.keyIndicators.map((k, i) => (
                <div key={i} className="rounded-lg border p-3">
                  <div className="flex items-baseline justify-between">
                    <span className="font-medium">{k.name}</span>
                    <span className="font-mono text-sm">
                      {k.value}
                      {k.change && (
                        <span className="ml-2 text-xs text-muted-foreground">{k.change}</span>
                      )}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{k.interpretation}</p>
                </div>
              ))}
            </div>
          </SectionCard>

          <div className="grid gap-4 lg:grid-cols-2">
            <SectionCard title="Economy Health">
              <div className="space-y-2">
                {r.economyHealth.map((e, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <Badge className={`${statusColor[e.status]} border-0 capitalize`}>
                      {e.status}
                    </Badge>
                    <div>
                      <span className="font-medium capitalize">{e.area}</span>
                      <p className="text-xs text-muted-foreground">{e.note}</p>
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>

            <SectionCard title="Alarm Panel">
              <div className="space-y-2">
                {r.alarms.map((a, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <Badge className={`${statusColor[a.level]} border-0 uppercase`}>
                      {a.level}
                    </Badge>
                    <div>
                      <span className="font-medium">{a.name}</span>
                      <p className="text-xs text-muted-foreground">{a.note}</p>
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>
          </div>

          <SectionCard
            title="Impact on Your Portfolio"
            explainText={r.portfolioImpact.map((p) => `${p.target}: ${p.note}`).join(" ")}
          >
            <div className="space-y-2">
              {r.portfolioImpact.map((p, i) => (
                <div key={i} className="flex items-start gap-2">
                  <Badge className={`${statusColor[p.impact] ?? "bg-muted"} border-0 capitalize`}>
                    {p.impact}
                  </Badge>
                  <div>
                    <span className="font-medium">{p.target}</span>
                    <p className="text-xs text-muted-foreground">{p.note}</p>
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="Bottom Line" explainText={r.bottomLine}>
            <p className="font-medium">{r.bottomLine}</p>
          </SectionCard>

          <Glossary items={r.glossary} />
          <Disclaimers items={r.disclaimers} />
        </>
      )}
    </div>
  )
}
