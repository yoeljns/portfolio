/** FRED (St. Louis Fed) series fetcher. Free API key: fred.stlouisfed.org */

export type FredObservation = { date: string; value: number }

export async function getFredSeries(
  seriesId: string,
  limit = 30,
): Promise<FredObservation[]> {
  const key = process.env.FRED_API_KEY
  if (!key) throw new Error("FRED_API_KEY not set")
  const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${seriesId}&api_key=${key}&file_type=json&sort_order=desc&limit=${limit}`
  const res = await fetch(url, { cache: "no-store" })
  if (!res.ok) throw new Error(`FRED HTTP ${res.status} for ${seriesId}`)
  const json = await res.json()
  const obs = (json.observations ?? [])
    .filter((o: any) => o.value !== ".")
    .map((o: any) => ({ date: o.date, value: Number(o.value) }))
  if (!obs.length) throw new Error(`FRED empty series ${seriesId}`)
  return obs // newest first
}

/** The series powering the Macro Report. Label → FRED series id. */
export const FRED_SERIES: Record<
  string,
  { id: string; label: string; unit: string; changeWindow?: number }
> = {
  t10y2y: { id: "T10Y2Y", label: "10Y–2Y Treasury spread", unit: "pp" },
  t10y3m: { id: "T10Y3M", label: "10Y–3M Treasury spread", unit: "pp" },
  breakeven5yFwd: { id: "T5YIFR", label: "5Y-forward breakeven inflation", unit: "%" },
  fedBalanceSheet: { id: "WALCL", label: "Fed balance sheet", unit: "$M", changeWindow: 13 },
  sahmRule: { id: "SAHMREALTIME", label: "Sahm rule recession indicator", unit: "pp" },
  hyOas: { id: "BAMLH0A0HYM2", label: "High-yield OAS", unit: "%" },
  dollarBroad: { id: "DTWEXBGS", label: "Broad dollar index", unit: "" },
  effr: { id: "EFFR", label: "Effective Fed Funds Rate", unit: "%" },
  housingStarts: { id: "HOUST", label: "Housing starts", unit: "k, SAAR", changeWindow: 3 },
  buildingPermits: { id: "PERMIT", label: "Building permits", unit: "k, SAAR", changeWindow: 3 },
  autoSales: { id: "TOTALSA", label: "Total vehicle sales", unit: "M, SAAR", changeWindow: 3 },
  bankCredit: { id: "TOTBKCR", label: "Bank credit, all commercial banks", unit: "$B", changeWindow: 13 },
  cpiYoY: { id: "CPIAUCSL", label: "CPI (index, SA)", unit: "index", changeWindow: 12 },
  unemployment: { id: "UNRATE", label: "Unemployment rate", unit: "%" },
  wtiOil: { id: "DCOILWTICO", label: "WTI crude oil", unit: "$/bbl" },
}

export type FredBundle = Record<
  string,
  { value: number; date: string; series: string; label: string; unit: string; change?: number }
>

/** Fetch all macro series in parallel; individual failures are dropped. */
export async function getFredBundle(): Promise<FredBundle> {
  const entries = Object.entries(FRED_SERIES)
  const results = await Promise.allSettled(
    entries.map(async ([key, cfg]) => {
      const limit = Math.max(30, (cfg.changeWindow ?? 0) + 2)
      const obs = await getFredSeries(cfg.id, limit)
      const latest = obs[0]
      let change: number | undefined
      if (cfg.changeWindow && obs.length > cfg.changeWindow) {
        change = latest.value - obs[cfg.changeWindow].value
      } else if (obs.length > 1) {
        change = latest.value - obs[1].value
      }
      return [
        key,
        {
          value: latest.value,
          date: latest.date,
          series: cfg.id,
          label: cfg.label,
          unit: cfg.unit,
          change,
        },
      ] as const
    }),
  )
  const bundle: FredBundle = {}
  for (const r of results) {
    if (r.status === "fulfilled") bundle[r.value[0]] = { ...r.value[1] }
  }
  if (!Object.keys(bundle).length) throw new Error("All FRED series failed")
  return bundle
}
