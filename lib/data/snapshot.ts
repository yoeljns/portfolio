import type {
  MarketSnapshot,
  SourceHealth,
  TickerHistory,
  TickerTech,
} from "@/lib/types"
import { SECTOR_ETFS, reportDate } from "@/lib/config"
import { getHistories } from "./yahoo"
import { getCboeChain } from "./cboe"
import { getFredBundle } from "./fred"
import { getFearGreed } from "./cnn"
import { getRatePath } from "./fedwatch"
import { getPortfolioNews } from "./news"
import { getEarningsCalendar } from "./earnings"
import { getUpcomingEvents } from "./econCalendar"
import { computeTech } from "@/lib/indicators/series"
import { computeGex } from "@/lib/indicators/gex"
import { computeVixStructure } from "@/lib/indicators/vix"
import { computeBreadth } from "@/lib/indicators/breadth"
import { computePortfolioTech } from "@/lib/indicators/portfolioTech"
import { computeRisk } from "@/lib/indicators/risk"
import { getAllTickers, getPortfolioData, getTrades } from "@/lib/portfolio/store"
import { getWatchlist } from "@/lib/portfolio/watchlist"
import {
  computePositions,
  enrichWithQuotes,
  summarize,
} from "@/lib/portfolio/analytics"
import { getChains, positionKeysByUnderlying } from "./chains"
import { markPositions } from "@/lib/options/marks"
import { rollupGreeks } from "@/lib/options/greeks"
import { computeIncome, realizedOptionsPnl } from "@/lib/options/income"
import { computeFlow } from "@/lib/options/flow"
import { updateIvHistory, buildIvView } from "@/lib/options/iv"
import type { Quote, OptionsAnalysis, WatchlistItem } from "@/lib/types"

const INDEX_SYMBOLS = ["SPY", "QQQ", "RSP", "^GSPC", "^IXIC", "SMH", "XBI", "BDRY"]
const VIX_SYMBOLS = ["^VIX", "^VIX9D", "^VIX3M"]

/**
 * Assemble the daily MarketSnapshot. Every source is fetched tolerantly;
 * failures land in `sources` so downstream consumers (LLM prompts, UI)
 * can say "unavailable" instead of silently missing data.
 */
export async function buildSnapshot(date = reportDate()): Promise<MarketSnapshot> {
  const sources: SourceHealth = {}
  const mark = (name: string, ok: boolean, error?: string) => {
    sources[name] = { ok, error, asOf: new Date().toISOString() }
  }

  const holdingTickers = await getAllTickers().catch(() => [] as string[])
  const watchlistItems: WatchlistItem[] = await getWatchlist().catch(() => [])
  const watchlistTickers = watchlistItems
    .map((w) => w.ticker)
    .filter((t) => !holdingTickers.includes(t))

  const sectorSymbols = SECTOR_ETFS.map((s) => s.ticker)
  const allHistorySymbols = [
    ...INDEX_SYMBOLS,
    ...VIX_SYMBOLS,
    ...sectorSymbols,
    ...holdingTickers,
    ...watchlistTickers,
  ]

  const [historiesR, cboeR, fredR, cnnR, rateR, newsR, earningsR] =
    await Promise.allSettled([
      getHistories(allHistorySymbols, "1y"),
      getCboeChain("SPX"),
      getFredBundle(),
      getFearGreed(),
      getRatePath(),
      getPortfolioNews([...holdingTickers, ...watchlistTickers]),
      getEarningsCalendar(holdingTickers),
    ])

  // --- histories → tech ---
  const histories: Map<string, TickerHistory> =
    historiesR.status === "fulfilled" ? historiesR.value : new Map()
  const missing = allHistorySymbols.filter((s) => !histories.has(s))
  mark(
    "yahoo",
    histories.size > 0,
    historiesR.status === "rejected"
      ? String(historiesR.reason)
      : missing.length
        ? `missing: ${missing.join(", ")}`
        : undefined,
  )

  const tech = (sym: string): TickerTech | undefined => {
    const h = histories.get(sym)
    return h ? computeTech(h) : undefined
  }

  const indices = INDEX_SYMBOLS.map(tech).filter(Boolean) as TickerTech[]
  const sectors = SECTOR_ETFS.map(({ ticker, sector }) => {
    const t = tech(ticker)
    return t ? { ...t, sector } : undefined
  }).filter(Boolean) as (TickerTech & { sector: string })[]
  const holdingsTech = holdingTickers.map(tech).filter(Boolean) as TickerTech[]

  // --- VIX term structure ---
  const vix = computeVixStructure({
    vix9d: histories.get("^VIX9D")?.last,
    vix: histories.get("^VIX")?.last,
    vix3m: histories.get("^VIX3M")?.last,
  })
  mark("vix", vix.vix != null, vix.vix == null ? "VIX unavailable" : undefined)

  // --- GEX (SPX chain, SPY fallback) ---
  let gex: MarketSnapshot["gex"]
  if (cboeR.status === "fulfilled") {
    try {
      gex = computeGex(cboeR.value)
      mark("cboe", true)
    } catch (e) {
      mark("cboe", false, `GEX compute failed: ${e}`)
    }
  } else {
    try {
      const spyChain = await getCboeChain("SPY")
      gex = computeGex(spyChain)
      gex.source += " (SPY proxy for SPX)"
      mark("cboe", true, "SPX chain failed; using SPY proxy")
    } catch (e) {
      mark("cboe", false, String(cboeR.reason))
    }
  }

  // --- FRED / CNN / rate path / news / earnings ---
  const fred = fredR.status === "fulfilled" ? fredR.value : {}
  mark(
    "fred",
    fredR.status === "fulfilled",
    fredR.status === "rejected" ? String(fredR.reason) : undefined,
  )

  const fearGreed = cnnR.status === "fulfilled" ? cnnR.value : undefined
  mark(
    "cnnFearGreed",
    cnnR.status === "fulfilled",
    cnnR.status === "rejected" ? String(cnnR.reason) : undefined,
  )

  const ratePath = rateR.status === "fulfilled" ? rateR.value : undefined
  mark(
    "ratePath",
    rateR.status === "fulfilled",
    rateR.status === "rejected" ? String(rateR.reason) : undefined,
  )

  const news = newsR.status === "fulfilled" ? newsR.value : []
  mark(
    "news",
    newsR.status === "fulfilled" && news.length > 0,
    newsR.status === "rejected"
      ? String(newsR.reason)
      : news.length === 0
        ? "no items"
        : undefined,
  )

  const earnings = earningsR.status === "fulfilled" ? earningsR.value : []
  mark("earnings", earningsR.status === "fulfilled")

  // --- breadth ---
  const breadth = sectors.length
    ? computeBreadth(sectors, tech("SPY"), tech("RSP"))
    : undefined

  // --- portfolio analytics (positions, alerts, setups, risk) ---
  let portfolio: MarketSnapshot["portfolio"]
  try {
    const [data, trades] = await Promise.all([getPortfolioData(), getTrades()])
    const quotes: Quote[] = holdingTickers
      .map((t) => {
        const h = histories.get(t)
        if (!h) return undefined
        return {
          symbol: t,
          price: h.last,
          prevClose: h.prevClose,
          changePct:
            h.prevClose && h.prevClose > 0
              ? ((h.last - h.prevClose) / h.prevClose) * 100
              : undefined,
          asOf: new Date().toISOString(),
        }
      })
      .filter(Boolean) as Quote[]
    const positions = enrichWithQuotes(computePositions(trades), quotes)
    const holdingHistories = new Map(
      holdingTickers.flatMap((t) => {
        const h = histories.get(t)
        return h ? [[t, h] as const] : []
      }),
    )
    const { alerts, setupCandidates } = computePortfolioTech(holdingHistories)
    const risk = computeRisk(
      positions.map((p) => ({ ...p, theme: data.tickerMeta[p.ticker]?.theme })),
      holdingHistories,
      { smh: histories.get("SMH"), spy: histories.get("SPY") },
      getUpcomingEvents(21),
    )
    // --- options analysis (marks, greeks, income, IV, flow) via cached chains ---
    let optionsAnalysis: OptionsAnalysis | undefined
    try {
      const optionUnderlyings = data.options
        .filter((o) => o.status === "open")
        .map((o) => o.underlying.toUpperCase())
      const chainTickers = [
        ...new Set([...optionUnderlyings, ...holdingTickers, ...watchlistTickers]),
      ]
      if (chainTickers.length) {
        const chains = await getChains(chainTickers, {
          keepByTicker: positionKeysByUnderlying(data.options),
        })
        const spots = new Map<string, number>()
        for (const [t, c] of chains) if (c.spot) spots.set(t, c.spot)

        const marks = markPositions(data.options, chains, spots)
        const ivHistory = await updateIvHistory(chains, date)
        // iv/flow views are scoped to OWNED tickers — they live under
        // portfolio.optionsAnalysis, which prompts present as holdings data.
        // Watchlist chains still feed updateIvHistory so rank history accrues.
        const ownedChainTickers = [
          ...new Set([...optionUnderlyings, ...holdingTickers]),
        ]
        optionsAnalysis = {
          marks,
          greeks: rollupGreeks(data.options, marks, spots),
          income: computeIncome(data.options),
          iv: buildIvView(ownedChainTickers, chains, ivHistory),
          flow: ownedChainTickers
            .map((t) => {
              const c = chains.get(t)
              return c ? computeFlow(c) : undefined
            })
            .filter(Boolean) as OptionsAnalysis["flow"],
        }
        mark("chains", chains.size > 0, chains.size === 0 ? "no chains" : undefined)
      }
    } catch (e) {
      mark("chains", false, String(e))
    }

    const summary = summarize(positions, data)
    summary.optionsRealized = realizedOptionsPnl(data.options)
    summary.optionsUnrealizedMark = optionsAnalysis?.marks
      .filter((m) => m.method === "mid")
      .reduce((s, m) => s + (m.pnl ?? 0), 0)
    summary.optionsPremiumCollectedYtd = optionsAnalysis?.income?.ytdCollected

    portfolio = {
      positions,
      summary,
      alerts,
      setupCandidates,
      risk,
      options: data.options,
      subPortfolios: data.subPortfolios,
      tickerMeta: data.tickerMeta,
      optionsAnalysis,
    }
    mark("portfolio", true)
  } catch (e) {
    mark("portfolio", false, String(e))
  }

  // --- watchlist block (tech + setups; excluded from P&L/risk) ---
  // A ticker that is both held and watched counts as a holding: it must not
  // appear here, or prompts would describe it as "not owned".
  let watchlist: MarketSnapshot["watchlist"]
  const wlOnlyItems = watchlistItems.filter(
    (w) => !holdingTickers.includes(w.ticker),
  )
  if (wlOnlyItems.length) {
    const wlHistories = new Map(
      wlOnlyItems.flatMap((w) => {
        const h = histories.get(w.ticker)
        return h ? [[w.ticker, h] as const] : []
      }),
    )
    const wl = computePortfolioTech(wlHistories)
    watchlist = {
      items: wlOnlyItems,
      tech: wl.tech,
      setupCandidates: wl.setupCandidates,
    }
    mark("watchlist", true)
  }

  return {
    date,
    generatedAt: new Date().toISOString(),
    sources,
    indices,
    sectors,
    vix,
    fearGreed,
    fred,
    ratePath,
    gex,
    holdingsTech,
    breadth,
    news,
    earnings,
    calendar: getUpcomingEvents(21),
    portfolio,
    watchlist,
  }
}
