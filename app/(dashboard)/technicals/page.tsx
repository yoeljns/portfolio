import { loadReportPage, ReportHeader, EmptyReport } from "@/components/report-shell"
import { SectionCard } from "@/components/section-card"
import { Glossary, Disclaimers } from "@/components/glossary"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import type { TechnicalsReport } from "@/lib/llm/schemas"

export const dynamic = "force-dynamic"

const statusColor: Record<string, string> = {
  strong: "bg-emerald-500/15 text-emerald-500",
  neutral: "bg-muted text-muted-foreground",
  weak: "bg-yellow-500/15 text-yellow-600",
  broken: "bg-red-500/15 text-red-500",
}

export default async function TechnicalsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>
}) {
  const { envelope, date, dates } = await loadReportPage<TechnicalsReport>(
    "technicals",
    searchParams,
  )
  const r = envelope?.data

  return (
    <div className="space-y-4">
      <ReportHeader
        kind="technicals"
        date={date}
        dates={dates}
        generatedAt={envelope?.generatedAt}
      />
      {!r ? (
        <EmptyReport kind="technicals" date={date} />
      ) : (
        <>
          <SectionCard title={r.headline} explainText={r.bottomLine}>
            <p className="font-medium">{r.bottomLine}</p>
          </SectionCard>

          <SectionCard
            title="Alerts"
            explainText={r.alerts.map((a) => `${a.type}: ${a.note}`).join(" ")}
          >
            <div className="space-y-3">
              {r.alerts.map((a, i) => (
                <div key={i} className="rounded-lg border p-3">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <span className="font-medium">{a.type}</span>
                    {a.tickers.map((t) => (
                      <Badge key={t} variant="outline" className="font-mono">
                        {t}
                      </Badge>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">{a.note}</p>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="Holdings Status">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ticker</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Note</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {r.holdingNotes.map((h, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-mono font-medium">{h.ticker}</TableCell>
                    <TableCell>
                      <Badge className={`${statusColor[h.status]} border-0 capitalize`}>
                        {h.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{h.note}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </SectionCard>

          {r.earningsWatch.length > 0 && (
            <SectionCard title="Earnings Watch">
              <div className="space-y-2">
                {r.earningsWatch.map((e, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <Badge variant="outline" className="shrink-0 font-mono">
                      {e.ticker}
                    </Badge>
                    <div className="text-sm">
                      {e.date && <span className="mr-2 font-mono text-xs">{e.date}</span>}
                      <span className="text-muted-foreground">{e.note}</span>
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}

          <SectionCard
            title="Setups"
            explainText={r.setups.map((s) => `${s.ticker}: ${s.thesis}`).join(" ")}
          >
            {r.setups.length === 0 ? (
              <p className="text-muted-foreground">
                No strong technical setups among current holdings today.
              </p>
            ) : (
              <div className="grid gap-3 lg:grid-cols-2">
                {r.setups.map((s, i) => (
                  <div key={i} className="rounded-lg border p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-mono text-lg font-semibold">{s.ticker}</span>
                      <div className="flex gap-2 font-mono text-xs">
                        <Badge className="border-0 bg-sky-500/15 text-sky-500">
                          Entry {s.entry}
                        </Badge>
                        <Badge className="border-0 bg-emerald-500/15 text-emerald-500">
                          Target {s.target}
                        </Badge>
                        <Badge className="border-0 bg-red-500/15 text-red-500">
                          Stop {s.stopLoss}
                        </Badge>
                      </div>
                    </div>
                    <p className="text-sm">{s.thesis}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{s.riskRewardNote}</p>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          {r.ivRead && (
            <SectionCard title="Implied Volatility Read" explainText={r.ivRead}>
              <p>{r.ivRead}</p>
            </SectionCard>
          )}

          {!!r.watchlistNotes?.length && (
            <SectionCard title="Watchlist (not owned)">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ticker</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Note</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {r.watchlistNotes.map((h, i) => (
                    <TableRow key={i}>
                      <TableCell className="font-mono font-medium">{h.ticker}</TableCell>
                      <TableCell>
                        <Badge className={`${statusColor[h.status]} border-0 capitalize`}>
                          {h.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{h.note}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </SectionCard>
          )}

          <Glossary items={r.glossary} />
          <Disclaimers items={r.disclaimers} />
        </>
      )}
    </div>
  )
}
