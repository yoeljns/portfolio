import { listReportDates } from "@/lib/blob"
import { getReport } from "@/lib/llm/generate"
import type { ReportKind } from "@/lib/config"
import { REPORT_LABELS } from "@/lib/config"
import type { ReportEnvelope } from "@/lib/types"
import { ReportToolbar } from "./report-toolbar"

/**
 * Server-side wrapper for every report page: resolves the requested (or
 * latest available) date, loads the report from Blob, renders a toolbar
 * with date history + regenerate, and an empty state when missing.
 */
export async function loadReportPage<T>(
  kind: ReportKind,
  searchParams: Promise<{ date?: string }>,
): Promise<{
  envelope: ReportEnvelope<T> | null
  date: string | null
  dates: string[]
}> {
  const { date: requested } = await searchParams
  const dates = await listReportDates()
  const date = requested ?? dates[0] ?? null
  const envelope = date ? await getReport<T>(kind, date) : null
  return { envelope, date, dates }
}

export function ReportHeader({
  kind,
  date,
  dates,
  generatedAt,
}: {
  kind: ReportKind
  date: string | null
  dates: string[]
  generatedAt?: string
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold">{REPORT_LABELS[kind]}</h1>
        {generatedAt && (
          <p className="text-xs text-muted-foreground">
            Generated {new Date(generatedAt).toLocaleString()} · AI-written from live
            data · not financial advice
          </p>
        )}
      </div>
      <ReportToolbar kind={kind} date={date} dates={dates} />
    </div>
  )
}

export function EmptyReport({ kind, date }: { kind: ReportKind; date: string | null }) {
  return (
    <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
      No {REPORT_LABELS[kind]} {date ? `for ${date}` : "yet"}. Use{" "}
      <span className="font-medium">Regenerate</span> above, or run the daily cron.
    </div>
  )
}
