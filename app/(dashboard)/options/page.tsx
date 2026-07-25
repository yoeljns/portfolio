import { loadReportPage, ReportHeader, EmptyReport } from "@/components/report-shell"
import { SectionCard } from "@/components/section-card"
import { Glossary, Disclaimers } from "@/components/glossary"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { GexChart } from "@/components/charts"
import { readJson, paths } from "@/lib/blob"
import type { OptionsReport } from "@/lib/llm/schemas"
import type { MarketSnapshot } from "@/lib/types"
import { GraduationCap } from "lucide-react"

export const dynamic = "force-dynamic"

export default async function OptionsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>
}) {
  const { envelope, date, dates } = await loadReportPage<OptionsReport>("options", searchParams)
  const r = envelope?.data
  const snap = date ? await readJson<MarketSnapshot>(paths.snapshot(date)) : null

  return (
    <div className="space-y-4">
      <ReportHeader kind="options" date={date} dates={dates} generatedAt={envelope?.generatedAt} />
      {!r ? (
        <EmptyReport kind="options" date={date} />
      ) : (
        <>
          <SectionCard title={r.headline} explainText={r.gexSummary.plainLanguage}>
            <div className="flex items-center gap-3">
              <Badge
                className={`border-0 text-sm ${
                  r.gexSummary.regime === "positive"
                    ? "bg-emerald-500/15 text-emerald-500"
                    : r.gexSummary.regime === "negative"
                      ? "bg-red-500/15 text-red-500"
                      : "bg-muted"
                }`}
              >
                {r.gexSummary.regime} gamma
              </Badge>
              {snap?.gex && (
                <span className="font-mono text-sm text-muted-foreground">
                  Total GEX {snap.gex.totalGexBn}$bn/1% · spot {snap.gex.spot}
                  {snap.gex.flipPoint != null && ` · flip ${snap.gex.flipPoint}`}
                </span>
              )}
            </div>
            <p>{r.gexSummary.plainLanguage}</p>
            <p className="text-xs text-muted-foreground">{r.gexSummary.detail}</p>
          </SectionCard>

          {snap?.gex && (
            <SectionCard
              title="Dealer Gamma by Strike"
              explainText={r.dealerPositioning}
            >
              <GexChart
                data={snap.gex.byStrike}
                spot={snap.gex.spot}
                flipPoint={snap.gex.flipPoint}
              />
              <p>{r.dealerPositioning}</p>
              <p className="text-xs text-muted-foreground">{snap.gex.source}</p>
            </SectionCard>
          )}

          {r.putCallRead && (
            <SectionCard title="Put/Call Positioning" explainText={r.putCallRead}>
              <p>{r.putCallRead}</p>
              {snap?.gex?.putCallOiRatio != null && (
                <p className="font-mono text-xs text-muted-foreground">
                  P/C open interest: {snap.gex.putCallOiRatio}
                  {snap.gex.putCallVolumeRatio != null &&
                    ` · P/C volume: ${snap.gex.putCallVolumeRatio}`}
                </p>
              )}
            </SectionCard>
          )}

          <SectionCard
            title="Scenario Tree"
            explainText={r.scenarios.map((s) => `${s.name} (${s.probabilityPct}%): ${s.implication}`).join(" ")}
          >
            <div className="grid gap-3 md:grid-cols-3">
              {r.scenarios.map((s, i) => (
                <div key={i} className="rounded-lg border p-3">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-medium">{s.name}</span>
                    <Badge variant="secondary">{s.probabilityPct}%</Badge>
                  </div>
                  <Progress value={s.probabilityPct} className="mb-2 h-1.5" />
                  {(s.spxLow != null || s.spxHigh != null) && (
                    <p className="font-mono text-xs">
                      S&P band: {s.spxLow ?? "…"} – {s.spxHigh ?? "…"}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    <span className="font-medium">Trigger:</span> {s.trigger}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{s.implication}</p>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="What It Means for You" explainText={r.whatItMeansForYou}>
            <p className="font-medium">{r.whatItMeansForYou}</p>
          </SectionCard>

          {!!r.yourPositions?.length && (
            <SectionCard
              title="Your Option Positions"
              explainText={r.yourPositions.map((p) => `${p.position}: ${p.note}`).join(" ")}
            >
              <div className="space-y-2">
                {r.yourPositions.map((p, i) => (
                  <div key={i} className="rounded-lg border p-3">
                    <span className="font-mono font-medium">{p.position}</span>
                    <p className="mt-1 text-xs text-muted-foreground">{p.note}</p>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}

          {!!r.ivHighlights?.length && (
            <SectionCard
              title="Implied Volatility Highlights"
              explainText={r.ivHighlights.map((h) => `${h.ticker}: ${h.note}`).join(" ")}
            >
              <div className="grid gap-2 md:grid-cols-2">
                {r.ivHighlights.map((h, i) => (
                  <div key={i} className="rounded-lg border p-3">
                    <span className="font-mono font-medium">{h.ticker}</span>
                    <p className="mt-1 text-xs text-muted-foreground">{h.note}</p>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}

          <SectionCard title={`Today's Lesson: ${r.educationSnippet.title}`}>
            <div className="flex gap-3">
              <GraduationCap className="mt-1 h-5 w-5 shrink-0 text-primary" />
              <p>{r.educationSnippet.body}</p>
            </div>
          </SectionCard>

          <Glossary items={r.glossary} />
          <Disclaimers items={r.disclaimers} />
        </>
      )}
    </div>
  )
}
