/** Phase-1 verification: options data layer. Run: pnpm tsx scripts/verify-options.ts */
import { getCboeChain } from "../lib/data/cboe"
import { computeGex } from "../lib/indicators/gex"
import { markPosition } from "../lib/options/marks"
import { rollupGreeks } from "../lib/options/greeks"
import { computeIncome, realizedOptionsPnl } from "../lib/options/income"
import { computeFlow } from "../lib/options/flow"
import { ivRank } from "../lib/options/iv"
import type { OptionPosition } from "../lib/types"

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(`ASSERT: ${msg}`)
}

async function live() {
  // 1. Live NVDA chain: bid/ask/theta/vega/iv30 parsed
  const nvda = await getCboeChain("NVDA")
  console.log("NVDA spot:", nvda.spot, "iv30:", nvda.iv30, "contracts:", nvda.options.length)
  assert(nvda.iv30 != null && nvda.iv30 > 0, "NVDA iv30 parsed")
  const liquid = nvda.options.find(
    (o) => o.openInterest > 500 && o.bid > 0 && Math.abs(o.strike - nvda.spot) / nvda.spot < 0.05,
  )
  assert(liquid, "found liquid near-ATM NVDA contract")
  console.log("liquid contract:", JSON.stringify(liquid))
  assert(liquid!.ask >= liquid!.bid, "ask >= bid")
  assert(liquid!.theta !== 0 || liquid!.vega !== 0, "greeks populated on ATM contract")

  // 2. Mark a synthetic position against the live chain
  const pos: OptionPosition = {
    id: "test1",
    underlying: "NVDA",
    type: liquid!.type,
    side: "long",
    strike: liquid!.strike,
    expiry: liquid!.expiry,
    contracts: 2,
    premium: 1.0,
    openDate: "2026-06-01",
    status: "open",
  }
  const mark = markPosition(pos, nvda)
  console.log("mark:", JSON.stringify(mark))
  assert(mark.method === "mid", "marked at mid")
  const expectedMid = (liquid!.bid + liquid!.ask) / 2
  assert(Math.abs((mark.mid ?? 0) - expectedMid) < 0.01, "mid math")
  assert(
    Math.abs((mark.currentValue ?? 0) - expectedMid * 200) < 1,
    "currentValue = mid × 200 for 2 long contracts",
  )

  // 3. Intrinsic fallback when no chain
  const orphan = markPosition({ ...pos, id: "t2", strike: 99999.5 }, nvda, nvda.spot)
  assert(orphan.method === "intrinsic", "fallback to intrinsic when contract missing")

  // 4. GEX unchanged after cboe.ts extension
  const spx = await getCboeChain("SPX")
  const gex = computeGex(spx)
  console.log("SPX GEX:", gex.totalGexBn, "flip:", gex.flipPoint, "regime:", gex.regime)
  assert(Math.abs(gex.totalGexBn) < 200, "GEX plausible")

  // 5. Flow
  const flow = computeFlow(nvda)
  console.log("NVDA flow:", JSON.stringify(flow))
  assert(flow && flow.topOiStrikes.length === 5, "top-5 OI strikes")
}

function fixtures() {
  // Short call: negative delta dollars
  const chain = {
    symbol: "TEST",
    spot: 100,
    asOf: "",
    options: [
      {
        root: "TEST", expiry: "2026-09-18", type: "call" as const, strike: 105,
        iv: 0.3, gamma: 0.02, delta: 0.45, openInterest: 100, volume: 10,
        bid: 2.0, ask: 2.2, theta: -0.05, vega: 0.12,
      },
    ],
  }
  const shortCall: OptionPosition = {
    id: "sc", underlying: "TEST", type: "call", side: "short", strike: 105,
    expiry: "2026-09-18", contracts: 1, premium: 3.0, openDate: "2026-06-01", status: "open",
  }
  const m = markPosition(shortCall, chain)
  assert(m.method === "mid", "short call marked")
  // received 300, now worth -210 → pnl = +90
  assert(Math.abs((m.pnl ?? 0) - 90) < 0.01, `short call pnl 90, got ${m.pnl}`)
  assert((m.delta ?? 0) < 0, "short call has negative signed delta")
  const greeks = rollupGreeks([shortCall], [m], new Map([["TEST", 100]]))
  assert(greeks, "greeks rollup exists")
  // netDeltaDollars = -0.45 × 100 × 100 = -4500
  assert(Math.abs(greeks!.netDeltaDollars - -4500) < 1, `netDelta$ -4500, got ${greeks!.netDeltaDollars}`)
  assert(greeks!.thetaPerDay > 0, "short option: positive theta/day")

  // Income: short put 1x @100, premium 2.5 → credit 250, collateral 10000
  const csp: OptionPosition = {
    id: "csp", underlying: "TEST", type: "put", side: "short", strike: 100,
    expiry: "2026-12-18", contracts: 1, premium: 2.5,
    openDate: `${new Date().getFullYear()}-02-01`, status: "open",
  }
  const income = computeIncome([csp])
  assert(income, "income computed")
  assert(income!.ytdCollected === 250, `ytd 250, got ${income!.ytdCollected}`)
  assert(income!.openShortCollateral === 10000, "collateral 10000")

  // Realized options P&L: long call bought 2.0 sold 3.5 → +150
  const closedLong: OptionPosition = {
    id: "cl", underlying: "TEST", type: "call", side: "long", strike: 100,
    expiry: "2026-03-20", contracts: 1, premium: 2.0, openDate: "2026-01-05",
    status: "closed", closePremium: 3.5, closeDate: "2026-02-01",
  }
  assert(realizedOptionsPnl([closedLong]) === 150, "realized long +150")
  // Short put sold 2.5, bought back 1.0 → +150
  const closedShort: OptionPosition = { ...csp, id: "cs", status: "closed", closePremium: 1.0, closeDate: "2026-03-01" }
  assert(realizedOptionsPnl([closedShort]) === 150, "realized short +150")

  // ivRank edges
  assert(ivRank([{ date: "2026-01-01", iv30: 30 }]) === undefined, "ivRank null under 20 obs")
  const series = Array.from({ length: 30 }, (_, i) => ({
    date: `2026-01-${String(i + 1).padStart(2, "0")}`,
    iv30: 20 + i, // 20..49, current 49 → rank 100
  }))
  assert(ivRank(series) === 100, `ivRank 100 at max, got ${ivRank(series)}`)
  const mid = [...series, { date: "2026-02-05", iv30: 34.5 }]
  const r = ivRank(mid)
  assert(r != null && r === 50, `ivRank 50 at midpoint, got ${r}`)

  console.log("fixture checks passed")
}

async function main() {
  fixtures()
  await live()
  console.log("\nOPTIONS DATA LAYER: ALL CHECKS PASSED")
}
main().catch((e) => {
  console.error("FAILED:", e.message)
  process.exit(1)
})
