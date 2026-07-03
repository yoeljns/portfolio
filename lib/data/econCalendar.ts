import type { EconEvent } from "@/lib/types"

/**
 * Static US macro calendar (no reliable free API).
 * FOMC dates are the Fed's published 2026 schedule; CPI dates follow the BLS
 * schedule (approximate); NFP = first Friday, OpEx = third Friday (computed).
 */

const FOMC_2026 = [
  "2026-01-28",
  "2026-03-18",
  "2026-04-29",
  "2026-06-17",
  "2026-07-29",
  "2026-09-16",
  "2026-10-28",
  "2026-12-09",
]

const CPI_2026 = [
  "2026-01-13",
  "2026-02-11",
  "2026-03-11",
  "2026-04-10",
  "2026-05-12",
  "2026-06-10",
  "2026-07-14",
  "2026-08-12",
  "2026-09-11",
  "2026-10-13",
  "2026-11-10",
  "2026-12-10",
]

function nthWeekday(year: number, month: number, weekday: number, n: number): string {
  const first = new Date(Date.UTC(year, month, 1))
  const offset = (weekday - first.getUTCDay() + 7) % 7
  const day = 1 + offset + (n - 1) * 7
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)
}

/** Events within [today, today + days]. */
export function getUpcomingEvents(days = 21, from = new Date()): EconEvent[] {
  const start = from.toISOString().slice(0, 10)
  const end = new Date(from.getTime() + days * 86400_000).toISOString().slice(0, 10)
  const events: EconEvent[] = []

  for (const d of FOMC_2026) {
    if (d >= start && d <= end)
      events.push({ date: d, event: "FOMC rate decision", importance: "high" })
  }
  for (const d of CPI_2026) {
    if (d >= start && d <= end)
      events.push({
        date: d,
        event: "CPI inflation report",
        importance: "high",
        note: "BLS schedule (approximate)",
      })
  }
  // NFP: first Friday; OpEx: third Friday
  for (let i = 0; i < 2; i++) {
    const ref = new Date(from.getFullYear(), from.getMonth() + i, 1)
    const nfp = nthWeekday(ref.getFullYear(), ref.getMonth(), 5, 1)
    const opex = nthWeekday(ref.getFullYear(), ref.getMonth(), 5, 3)
    if (nfp >= start && nfp <= end)
      events.push({ date: nfp, event: "Nonfarm payrolls (jobs report)", importance: "high" })
    if (opex >= start && opex <= end)
      events.push({
        date: opex,
        event: "Monthly options expiration (OpEx)",
        importance: "medium",
        note: [2, 5, 8, 11].includes(ref.getMonth())
          ? "Quarterly triple witching"
          : undefined,
      })
  }
  return events.sort((a, b) => a.date.localeCompare(b.date))
}
