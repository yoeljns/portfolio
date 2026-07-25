import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PerformanceChart } from "@/components/performance-chart"
import { readJson, paths } from "@/lib/blob"
import { getTrades } from "@/lib/portfolio/store"
import { computePerformance, type PerfHistory } from "@/lib/performance"

export const dynamic = "force-dynamic"

export default async function PerformancePage() {
  const [doc, trades] = await Promise.all([
    readJson<PerfHistory>(paths.perfHistory),
    getTrades().catch(() => []),
  ])
  const stats = computePerformance(doc?.points ?? [], trades)

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Performance</h1>
        <p className="text-sm text-muted-foreground">
          Your portfolio vs SPY and QQQ, indexed to 100 at tracking start
        </p>
      </div>

      {!stats ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          Not enough history yet — a value point is recorded by each daily report run.
          Come back after two cron runs (tracking cannot be backfilled).
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label={`Total return (${stats.days} days)`}
              value={`${stats.totalReturnPct > 0 ? "+" : ""}${stats.totalReturnPct}%`}
              tone={stats.totalReturnPct}
            />
            <Stat
              label="vs SPY"
              value={
                stats.vsSpyPct != null
                  ? `${stats.vsSpyPct > 0 ? "+" : ""}${stats.vsSpyPct}pp`
                  : "—"
              }
              tone={stats.vsSpyPct}
            />
            <Stat
              label="Best / worst day"
              value={
                stats.bestDay && stats.worstDay
                  ? `+${stats.bestDay.pct}% / ${stats.worstDay.pct}%`
                  : "—"
              }
            />
            <Stat label="Max drawdown" value={`${stats.maxDrawdownPct}%`} tone={stats.maxDrawdownPct} />
          </div>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Indexed performance since {stats.firstDate}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <PerformanceChart series={stats.series} />
              <p className="mt-3 text-xs text-muted-foreground">
                Methodology: daily flow-adjusted returns (Modified-Dietz-style) — cash you
                add or remove via trades is excluded from performance, so buying more stock
                doesn't count as "gains". Benchmarks use SPY/QQQ closes from the same daily
                snapshot. Tracking started {stats.firstDate}; earlier history can't be
                backfilled. Options P&L is included via portfolio value where marked.
              </p>
            </CardContent>
          </Card>
        </>
      )}
    </div>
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
