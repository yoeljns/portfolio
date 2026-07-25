import { readJson, writeJson, paths, listReportDates } from "@/lib/blob"
import type { MarketSnapshot, ReportEnvelope } from "@/lib/types"
import type { TechnicalsReport } from "@/lib/llm/schemas"

/**
 * Daily alert engine — the "system warned us before the drop" feature.
 * Pure evaluation over today's vs yesterday's snapshots; state-change rules
 * (crossings, flips) only fire when the state actually changed, so a
 * persistent condition doesn't re-alert every day.
 */

export type AlertRule =
  | "vix_spike"
  | "gex_flip"
  | "below_200d"
  | "setup_stop_hit"
  | "earnings_soon"
  | "portfolio_drawdown"
  | "fear_greed_extreme"
  | "watchlist_target"

export type Alert = {
  id: string
  rule: AlertRule
  severity: "info" | "warning" | "critical"
  ticker?: string
  title: string
  detail: string
}

export type AlertsDoc = {
  date: string
  generatedAt: string
  emailSentAt?: string
  alerts: Alert[]
}

export function evaluateAlerts(input: {
  today: MarketSnapshot
  yesterday?: MarketSnapshot | null
  technicals?: ReportEnvelope<TechnicalsReport> | null
}): Alert[] {
  const { today, yesterday, technicals } = input
  const alerts: Alert[] = []
  const add = (a: Omit<Alert, "id">) =>
    alerts.push({ ...a, id: `${a.rule}:${a.ticker ?? "market"}` })

  // 1. VIX spike: crosses above 25, or +20% in a day
  const vixNow = today.vix?.vix
  const vixPrev = yesterday?.vix?.vix
  if (vixNow != null) {
    const crossed25 = vixNow > 25 && (vixPrev == null || vixPrev <= 25)
    const spiked =
      vixPrev != null && vixPrev > 0 && (vixNow - vixPrev) / vixPrev >= 0.2
    if (crossed25 || spiked) {
      add({
        rule: "vix_spike",
        severity: vixNow > 30 ? "critical" : "warning",
        title: `VIX ${spiked ? "spiked" : "crossed 25"}: ${vixNow}`,
        detail: `VIX at ${vixNow}${vixPrev != null ? ` (prev ${vixPrev})` : ""}. Elevated volatility — expect larger swings; review position sizing and hedges.`,
      })
    }
  }

  // 2. Dealer gamma regime flip
  const gexNow = today.gex?.regime
  const gexPrev = yesterday?.gex?.regime
  if (gexNow && gexPrev && gexNow !== gexPrev) {
    add({
      rule: "gex_flip",
      severity: gexNow === "negative" ? "warning" : "info",
      title: `Dealer gamma flipped ${gexPrev} → ${gexNow}`,
      detail:
        gexNow === "negative"
          ? "Dealers are now positioned to amplify moves rather than cushion them. Sharp moves can accelerate — avoid oversized new entries."
          : "Dealers are back to dampening moves. Volatility should compress.",
    })
  }

  // 3. Holding crossed below its 200-day MA (state change)
  const prevTech = new Map(
    (yesterday?.holdingsTech ?? []).map((t) => [t.symbol, t]),
  )
  for (const t of today.holdingsTech) {
    const prev = prevTech.get(t.symbol)
    if (t.above200d === false && prev?.above200d === true) {
      add({
        rule: "below_200d",
        severity: "warning",
        ticker: t.symbol,
        title: `${t.symbol} broke below its 200-day average`,
        detail: `${t.symbol} at ${t.last} vs 200-day ${t.sma200}. The long-term trend line is broken — a classic risk signal worth reviewing.`,
      })
    }
  }

  // 4. Price at/below an active setup stop-loss
  const priceBySymbol = new Map(today.holdingsTech.map((t) => [t.symbol, t.last]))
  for (const s of technicals?.data?.setups ?? []) {
    const price = priceBySymbol.get(s.ticker)
    if (price != null && price <= s.stopLoss) {
      add({
        rule: "setup_stop_hit",
        severity: "critical",
        ticker: s.ticker,
        title: `${s.ticker} hit the setup stop-loss (${s.stopLoss})`,
        detail: `Price ${price} is at/below the stop ${s.stopLoss} from yesterday's setups. Setup invalidated — act per your plan.`,
      })
    }
  }

  // 5. Earnings within 3 days
  const in3d = new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10)
  for (const e of today.earnings) {
    if (e.date && e.date >= today.date && e.date <= in3d) {
      add({
        rule: "earnings_soon",
        severity: "info",
        ticker: e.ticker,
        title: `${e.ticker} reports earnings ${e.date}`,
        detail: `Earnings within 3 days. Expect elevated volatility; consider position size and whether IV is rich enough to sell or cheap enough to hedge.`,
      })
    }
  }

  // 6. Portfolio down ≥2% on the day
  const dayChange = today.portfolio?.summary.dayChangePct
  if (dayChange != null && dayChange <= -2) {
    add({
      rule: "portfolio_drawdown",
      severity: dayChange <= -4 ? "critical" : "warning",
      title: `Portfolio ${dayChange.toFixed(2)}% on the day`,
      detail: `A ${dayChange.toFixed(2)}% single-day move. Check the Protect report before reacting — panic-selling drawdowns is the classic mistake.`,
    })
  }

  // 7. Fear & Greed entering an extreme (state change)
  const fgNow = today.fearGreed?.score
  const fgPrev = yesterday?.fearGreed?.score
  if (fgNow != null) {
    const inExtreme = fgNow < 15 || fgNow > 85
    const wasExtreme = fgPrev != null && (fgPrev < 15 || fgPrev > 85)
    if (inExtreme && !wasExtreme) {
      add({
        rule: "fear_greed_extreme",
        severity: "info",
        title: `Fear & Greed at extreme: ${fgNow} (${today.fearGreed?.rating})`,
        detail:
          fgNow < 15
            ? "Extreme fear is historically a contrarian buying zone — panic rarely lasts."
            : "Extreme greed — historically a time for caution, not chasing.",
      })
    }
  }

  // 8. Watchlist ticker crossed down to its target price
  const wlTech = new Map((today.watchlist?.tech ?? []).map((t) => [t.symbol, t]))
  const wlPrev = new Map(
    (yesterday?.watchlist?.tech ?? []).map((t) => [t.symbol, t]),
  )
  for (const item of today.watchlist?.items ?? []) {
    if (item.targetPrice == null) continue
    const now = wlTech.get(item.ticker)?.last
    const prev = wlPrev.get(item.ticker)?.last
    if (now != null && now <= item.targetPrice && (prev == null || prev > item.targetPrice)) {
      add({
        rule: "watchlist_target",
        severity: "info",
        ticker: item.ticker,
        title: `${item.ticker} reached your target ${item.targetPrice}`,
        detail: `${item.ticker} at ${now}, at/below your watchlist target of ${item.targetPrice}. Time to look at the setup.${item.note ? ` Your note: "${item.note}"` : ""}`,
      })
    }
  }

  const order = { critical: 0, warning: 1, info: 2 }
  return alerts.sort((a, b) => order[a.severity] - order[b.severity])
}

/** Cron step: load inputs from Blob, evaluate, persist. */
export async function runAlertsStep(date: string): Promise<AlertsDoc> {
  const today = await readJson<MarketSnapshot>(paths.snapshot(date))
  if (!today) throw new Error("No snapshot for today — run snapshot step first")

  const dates = await listReportDates()
  const prevDate = dates.find((d) => d < date)
  const yesterday = prevDate
    ? await readJson<MarketSnapshot>(paths.snapshot(prevDate))
    : null
  // Stops come from the PREVIOUS day's setups: today's setups are derived
  // from today's snapshot, so today's price can never already be below them.
  const technicals = await readJson<ReportEnvelope<TechnicalsReport>>(
    paths.report(prevDate ?? date, "technicals"),
  )

  const existing = await readJson<AlertsDoc>(paths.alerts(date))
  const doc: AlertsDoc = {
    date,
    generatedAt: new Date().toISOString(),
    emailSentAt: existing?.emailSentAt,
    alerts: evaluateAlerts({ today, yesterday, technicals }),
  }
  await writeJson(paths.alerts(date), doc)
  await writeJson(paths.alertsLatest, doc)
  return doc
}
