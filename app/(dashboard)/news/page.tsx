import { loadReportPage, ReportHeader, EmptyReport } from "@/components/report-shell"
import { SectionCard } from "@/components/section-card"
import { Glossary, Disclaimers } from "@/components/glossary"
import { Badge } from "@/components/ui/badge"
import type { NewsReport } from "@/lib/llm/schemas"
import { ExternalLink } from "lucide-react"

export const dynamic = "force-dynamic"

const sentimentColor: Record<string, string> = {
  bullish: "bg-emerald-500/15 text-emerald-500",
  bearish: "bg-red-500/15 text-red-500",
  mixed: "bg-yellow-500/15 text-yellow-600",
  quiet: "bg-muted text-muted-foreground",
}

export default async function NewsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>
}) {
  const { envelope, date, dates } = await loadReportPage<NewsReport>("news", searchParams)
  const r = envelope?.data

  return (
    <div className="space-y-4">
      <ReportHeader kind="news" date={date} dates={dates} generatedAt={envelope?.generatedAt} />
      {!r ? (
        <EmptyReport kind="news" date={date} />
      ) : (
        <>
          <SectionCard title={r.headline} explainText={r.overallNarrative}>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">News flow:</span>
              <Badge className={`${sentimentColor[r.overallSentiment]} border-0 capitalize`}>
                {r.overallSentiment}
              </Badge>
            </div>
            <p>{r.overallNarrative}</p>
          </SectionCard>

          <div className="grid gap-4 lg:grid-cols-2">
            {r.byTicker.map((t, i) => (
              <SectionCard
                key={i}
                title={t.ticker}
                explainText={t.summary}
              >
                <Badge className={`${sentimentColor[t.sentiment]} border-0 capitalize`}>
                  {t.sentiment}
                </Badge>
                <p>{t.summary}</p>
                {t.topHeadlines.length > 0 && (
                  <ul className="space-y-1 border-t pt-2">
                    {t.topHeadlines.map((h, j) => (
                      <li key={j}>
                        <a
                          href={h.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-start gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                        >
                          <ExternalLink className="mt-0.5 h-3 w-3 shrink-0" />
                          {h.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>
            ))}
          </div>

          {r.watchItems.length > 0 && (
            <SectionCard title="Watch Items">
              <ul className="list-disc space-y-1 pl-5">
                {r.watchItems.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </SectionCard>
          )}

          {!!r.watchlistItems?.length && (
            <SectionCard title="Watchlist News (not owned)">
              <div className="space-y-2">
                {r.watchlistItems.map((t, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <Badge className={`${sentimentColor[t.sentiment]} border-0 capitalize`}>
                      {t.sentiment}
                    </Badge>
                    <div>
                      <span className="font-mono font-medium">{t.ticker}</span>
                      <p className="text-xs text-muted-foreground">{t.summary}</p>
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}

          <Glossary items={r.glossary} />
          <Disclaimers items={r.disclaimers} />
        </>
      )}
    </div>
  )
}
