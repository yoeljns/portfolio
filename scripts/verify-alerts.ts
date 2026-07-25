/** Alert engine fixtures. Run: pnpm tsx scripts/verify-alerts.ts */
import { evaluateAlerts } from "../lib/alerts"
import type { MarketSnapshot, ReportEnvelope } from "../lib/types"
import type { TechnicalsReport } from "../lib/llm/schemas"

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(`ASSERT: ${msg}`)
}

const base = (over: Partial<MarketSnapshot>): MarketSnapshot =>
  ({
    date: "2026-07-03",
    generatedAt: "",
    sources: {},
    indices: [],
    sectors: [],
    vix: { state: "contango" },
    fred: {},
    holdingsTech: [],
    news: [],
    earnings: [],
    calendar: [],
    ...over,
  }) as MarketSnapshot

// Yesterday: calm baseline
const yesterday = base({
  date: "2026-07-02",
  vix: { vix: 16, state: "contango" } as any,
  gex: { regime: "positive" } as any,
  fearGreed: { score: 40, rating: "fear" } as any,
  holdingsTech: [
    { symbol: "NVDA", last: 210, sma200: 180, above200d: true } as any,
    { symbol: "AMD", last: 100, sma200: 95, above200d: true } as any,
  ],
  watchlist: {
    items: [{ ticker: "PLTR", targetPrice: 50, addedAt: "" }],
    tech: [{ symbol: "PLTR", last: 55 } as any],
    setupCandidates: [],
  },
})

// Today: everything trips
const today = base({
  vix: { vix: 26, state: "backwardation" } as any, // rule 1 (cross 25 + >20% spike)
  gex: { regime: "negative" } as any, // rule 2 (flip)
  fearGreed: { score: 12, rating: "extreme fear" } as any, // rule 7 (entering extreme)
  holdingsTech: [
    { symbol: "NVDA", last: 175, sma200: 180, above200d: false } as any, // rule 3 (cross below)
    { symbol: "AMD", last: 88, sma200: 95, above200d: false } as any, // rule 3? AMD was true yesterday → also fires... make AMD false yesterday
  ],
  earnings: [{ ticker: "NVDA", date: "2026-07-05" }], // rule 5 (within 3d)
  portfolio: {
    summary: { dayChangePct: -2.5, totalValue: 1, totalCost: 1, totalUnrealized: 0, totalRealized: 0, bySubPortfolio: [] },
  } as any, // rule 6
  watchlist: {
    items: [{ ticker: "PLTR", targetPrice: 50, addedAt: "" }],
    tech: [{ symbol: "PLTR", last: 49 } as any], // rule 8 (crossed down to target)
    setupCandidates: [],
  },
})
// AMD already below yesterday → should NOT fire for AMD
;(yesterday.holdingsTech[1] as any).above200d = false

const technicals: ReportEnvelope<TechnicalsReport> = {
  kind: "technicals",
  date: "2026-07-03",
  generatedAt: "",
  model: "",
  data: {
    headline: "",
    alerts: [],
    holdingNotes: [],
    earningsWatch: [],
    setups: [
      { ticker: "NVDA", thesis: "", entry: 200, target: 230, stopLoss: 190, riskRewardNote: "" }, // rule 4: last 175 <= 190
    ],
    bottomLine: "",
    glossary: [],
    disclaimers: [],
  },
}

const alerts = evaluateAlerts({ today, yesterday, technicals })
const rules = alerts.map((a) => a.rule).sort()
console.log("fired:", rules.join(", "))

const expected = [
  "below_200d", // NVDA only
  "earnings_soon",
  "fear_greed_extreme",
  "gex_flip",
  "portfolio_drawdown",
  "setup_stop_hit",
  "vix_spike",
  "watchlist_target",
]
assert(
  JSON.stringify(rules) === JSON.stringify(expected.sort()),
  `all 8 rules fire exactly once, got: ${rules.join(",")}`,
)
assert(!alerts.some((a) => a.rule === "below_200d" && a.ticker === "AMD"), "AMD (already below) did not re-fire")
assert(alerts[0].severity === "critical", "critical sorted first")

// No-op pair: same snapshots twice → only persistent-condition rules (none here) fire
const calmToday = { ...yesterday, date: "2026-07-03" }
const none = evaluateAlerts({ today: calmToday, yesterday, technicals: null })
assert(none.length === 0, `calm day produces no alerts, got ${none.map((a) => a.rule).join(",")}`)

// State-change rules don't re-fire the day after
const dayAfter = evaluateAlerts({ today: { ...today, date: "2026-07-04" }, yesterday: today, technicals })
assert(!dayAfter.some((a) => a.rule === "gex_flip"), "gamma flip doesn't re-fire while unchanged")
assert(!dayAfter.some((a) => a.rule === "below_200d"), "200d break doesn't re-fire")
assert(!dayAfter.some((a) => a.rule === "fear_greed_extreme"), "F&G extreme doesn't re-fire")
assert(!dayAfter.some((a) => a.rule === "vix_spike"), "vix cross doesn't re-fire at same level")
assert(!dayAfter.some((a) => a.rule === "watchlist_target"), "watchlist target doesn't re-fire")

console.log("ALERTS ENGINE: ALL CHECKS PASSED")
