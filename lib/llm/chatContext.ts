import { readJson, paths, listReportDates } from "@/lib/blob"
import { REPORT_KINDS } from "@/lib/config"
import type { MarketSnapshot, ReportEnvelope } from "@/lib/types"
import type { AlertsDoc } from "@/lib/alerts"

/**
 * Compact grounding context for the analyst chat: latest snapshot slice,
 * positions with P&L, greeks, report bottom lines, alerts, watchlist.
 * Budgeted to ~12k chars so chat stays fast and cheap.
 */

const BUDGET = 12_000

export async function buildChatContext(): Promise<string> {
  const dates = await listReportDates()
  const date = dates[0]
  if (!date) {
    return "No reports or market data have been generated yet. Tell the user to run 'Generate today's reports' on the dashboard first; you can still answer general educational questions."
  }

  const [snap, alerts] = await Promise.all([
    readJson<MarketSnapshot>(paths.snapshot(date)),
    readJson<AlertsDoc>(paths.alertsLatest),
  ])

  const bottomLines: Record<string, string> = {}
  for (const kind of REPORT_KINDS) {
    const env = await readJson<ReportEnvelope<any>>(paths.report(date, kind))
    if (!env?.data) continue
    const d = env.data
    bottomLines[kind] =
      d.bottomLine ?? d.whatItMeansForYou ?? d.overallNarrative ?? d.topStory ?? ""
  }

  const ctx = {
    asOf: { reportDate: date, snapshotAt: snap?.generatedAt },
    market: snap
      ? {
          indices: snap.indices.map((i) => ({
            s: i.symbol,
            last: i.last,
            d1: i.changePct1d,
            above200d: i.above200d,
          })),
          vix: snap.vix,
          fearGreed: snap.fearGreed,
          gex: snap.gex
            ? {
                regime: snap.gex.regime,
                totalGexBn: snap.gex.totalGexBn,
                flipPoint: snap.gex.flipPoint,
                spot: snap.gex.spot,
              }
            : undefined,
          breadth: snap.breadth
            ? {
                sectorsUp: `${snap.breadth.sectorsUp1d}/${snap.breadth.sectorsTotal}`,
                strongest: snap.breadth.strongestSectors5d,
                weakest: snap.breadth.weakestSectors5d,
              }
            : undefined,
          calendar: snap.calendar,
        }
      : "unavailable",
    portfolio: snap?.portfolio
      ? {
          summary: snap.portfolio.summary,
          positions: snap.portfolio.positions.filter((p) => p.quantity > 0),
          openOptions: snap.portfolio.options.filter((o) => o.status === "open"),
          optionMarks: snap.portfolio.optionsAnalysis?.marks,
          greeks: snap.portfolio.optionsAnalysis?.greeks,
          iv: snap.portfolio.optionsAnalysis?.iv,
          risk: snap.portfolio.risk,
          techAlerts: snap.portfolio.alerts,
          holdingsTech: snap.holdingsTech,
        }
      : "unavailable",
    watchlist: snap?.watchlist?.items,
    todaysAlerts: alerts?.alerts,
    reportBottomLines: bottomLines,
  }

  let json = JSON.stringify(ctx)
  if (json.length > BUDGET) {
    // drop the heaviest optional blocks until under budget
    const slim: any = { ...ctx }
    delete slim.portfolio?.holdingsTech
    json = JSON.stringify(slim)
    if (json.length > BUDGET && slim.market !== "unavailable") {
      delete slim.market.calendar
      json = JSON.stringify(slim)
    }
    if (json.length > BUDGET) json = json.slice(0, BUDGET)
  }
  return json
}

export const CHAT_SYSTEM = `You are the user's private buy-side analyst inside their personal investment platform ("Invest Intel"). You know their actual portfolio, option positions, risk metrics, today's market snapshot, alerts, and the daily reports' conclusions — all provided in CONTEXT below.

HARD RULES:
- Use ONLY the numbers in CONTEXT. If asked about data you don't have (intraday moves, other tickers' fundamentals, anything not in CONTEXT), say what you don't have and answer qualitatively or point them to the relevant report page.
- Never invent prices, probabilities, or dates.
- Educational, plain language; define jargon in a short parenthesis on first use.
- Be direct and concrete. When the honest answer is "the data doesn't say", say that.
- You give analysis and education, not financial advice — no "you should buy/sell X". Frame as considerations and tradeoffs.
- Keep answers tight: 2-6 short paragraphs or a compact list.`
