import { loadReportPage, ReportHeader, EmptyReport } from "@/components/report-shell"
import { SectionCard } from "@/components/section-card"
import { Glossary, Disclaimers } from "@/components/glossary"
import { Badge } from "@/components/ui/badge"
import { SectorRotationChart, VixTermChart } from "@/components/charts"
import { readJson, paths } from "@/lib/blob"
import type { PulseReport } from "@/lib/llm/schemas"
import type { MarketSnapshot } from "@/lib/types"
import { ArrowDownRight, ArrowUpRight, AlertTriangle } from "lucide-react"

export const dynamic = "force-dynamic"

export default async function PulsePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>
}) {
  const { envelope, date, dates } = await loadReportPage<PulseReport>("pulse", searchParams)
  const r = envelope?.data
  const snap = date ? await readJson<MarketSnapshot>(paths.snapshot(date)) : null

  return (
    <div className="space-y-4">
      <ReportHeader kind="pulse" date={date} dates={dates} generatedAt={envelope?.generatedAt} />
      {!r ? (
        <EmptyReport kind="pulse" date={date} />
      ) : (
        <>
          <SectionCard title={r.headline} explainText={r.marketState}>
            <p>{r.marketState}</p>
          </SectionCard>

          <SectionCard title="Sector Rotation" explainText={r.rotation.narrative}>
            {snap?.breadth && <SectorRotationChart data={snap.breadth.rotationMap} />}
            <p>{r.rotation.narrative}</p>
            <div className="flex flex-wrap gap-4 pt-1">
              <div className="space-y-1">
                <span className="flex items-center gap-1 text-xs font-medium text-emerald-500">
                  <ArrowUpRight className="h-3 w-3" /> Inflows
                </span>
                <div className="flex flex-wrap gap-1">
                  {r.rotation.inflows.map((s, i) => (
                    <Badge key={i} className="border-0 bg-emerald-500/15 text-emerald-500">
                      {s}
                    </Badge>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <span className="flex items-center gap-1 text-xs font-medium text-red-500">
                  <ArrowDownRight className="h-3 w-3" /> Outflows
                </span>
                <div className="flex flex-wrap gap-1">
                  {r.rotation.outflows.map((s, i) => (
                    <Badge key={i} className="border-0 bg-red-500/15 text-red-500">
                      {s}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>
          </SectionCard>

          <div className="grid gap-4 lg:grid-cols-2">
            <SectionCard title="Breadth" explainText={r.breadthRead}>
              {snap?.breadth && (
                <p className="text-2xl font-semibold">
                  {snap.breadth.sectorsUp1d}
                  <span className="text-sm font-normal text-muted-foreground">
                    {" "}
                    of {snap.breadth.sectorsTotal} sectors up
                  </span>
                </p>
              )}
              <p>{r.breadthRead}</p>
            </SectionCard>

            <SectionCard title="VIX Term Structure" explainText={r.vixRead.narrative}>
              {snap?.vix && (
                <VixTermChart vix9d={snap.vix.vix9d} vix={snap.vix.vix} vix3m={snap.vix.vix3m} />
              )}
              <p className="flex items-start gap-2">
                {r.vixRead.warning && (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-yellow-500" />
                )}
                <span>{r.vixRead.narrative}</span>
              </p>
            </SectionCard>
          </div>

          <SectionCard
            title="Moving Average Status"
            explainText={r.maStatus.map((m) => `${m.symbol}: ${m.note}`).join(" ")}
          >
            <div className="grid gap-2 md:grid-cols-2">
              {r.maStatus.map((m, i) => (
                <div key={i} className="rounded-lg border p-3">
                  <span className="font-medium">{m.symbol}</span>
                  <p className="text-xs text-muted-foreground">{m.note}</p>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard
            title="Sentiment"
            explainText={r.sentiment.map((s) => `${s.name} at ${s.value}: ${s.read}`).join(" ")}
          >
            <div className="grid gap-3 md:grid-cols-2">
              {r.sentiment.map((s, i) => (
                <div key={i} className="rounded-lg border p-3">
                  <div className="flex items-baseline justify-between">
                    <span className="font-medium">{s.name}</span>
                    <span className="font-mono text-sm">{s.value}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{s.read}</p>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="Catalyst Calendar (next 3 weeks)">
            <div className="space-y-2">
              {r.catalysts.map((c, i) => (
                <div key={i} className="flex items-start gap-3">
                  <Badge variant="outline" className="shrink-0 font-mono">
                    {c.date}
                  </Badge>
                  <div>
                    <span className="font-medium">{c.event}</span>
                    <p className="text-xs text-muted-foreground">{c.whyItMatters}</p>
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>

          <div className="grid gap-4 lg:grid-cols-2">
            <SectionCard title="Contrarian Take" explainText={r.contrarianTake}>
              <p className="italic">{r.contrarianTake}</p>
            </SectionCard>
            <SectionCard title="Bottom Line" explainText={r.bottomLine}>
              <p className="font-medium">{r.bottomLine}</p>
            </SectionCard>
          </div>

          <Glossary items={r.glossary} />
          <Disclaimers items={r.disclaimers} />
        </>
      )}
    </div>
  )
}
