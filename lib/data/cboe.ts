/**
 * CBOE free delayed options chains, including precomputed greeks and OI.
 * Index symbols use an underscore prefix: _SPX.json; equities: AAPL.json.
 */

export type CboeOption = {
  root: string
  expiry: string // YYYY-MM-DD
  type: "call" | "put"
  strike: number
  iv: number
  gamma: number
  delta: number
  openInterest: number
  volume: number
  bid: number
  ask: number
  theta: number
  vega: number
}

export type CboeChain = {
  symbol: string
  spot: number
  asOf: string
  iv30?: number // symbol-level 30-day implied volatility (%)
  iv30ChangePct?: number
  options: CboeOption[]
}

const OPTION_RE = /^([A-Z]+)(\d{2})(\d{2})(\d{2})([CP])(\d{8})$/

export function parseOptionSymbol(
  sym: string,
): Pick<CboeOption, "root" | "expiry" | "type" | "strike"> | null {
  const m = OPTION_RE.exec(sym)
  if (!m) return null
  const [, root, yy, mm, dd, cp, strikeRaw] = m
  return {
    root,
    expiry: `20${yy}-${mm}-${dd}`,
    type: cp === "C" ? "call" : "put",
    strike: Number(strikeRaw) / 1000,
  }
}

export async function getCboeChain(symbol: string): Promise<CboeChain> {
  const isIndex = symbol.startsWith("^") || ["SPX", "VIX", "NDX", "RUT", "DJX"].includes(symbol)
  const clean = symbol.replace("^", "")
  const path = isIndex ? `_${clean}` : clean.toUpperCase()
  const res = await fetch(
    `https://cdn.cboe.com/api/global/delayed_quotes/options/${path}.json`,
    {
      headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
      cache: "no-store",
    },
  )
  if (!res.ok) throw new Error(`CBOE HTTP ${res.status} for ${symbol}`)
  const json = await res.json()
  const data = json?.data
  if (!data?.options?.length) throw new Error(`CBOE empty chain for ${symbol}`)
  const spot: number = data.current_price ?? data.close
  const options: CboeOption[] = []
  for (const o of data.options) {
    const parsed = parseOptionSymbol(o.option)
    if (!parsed) continue
    options.push({
      ...parsed,
      iv: Number(o.iv) || 0,
      gamma: Number(o.gamma) || 0,
      delta: Number(o.delta) || 0,
      openInterest: Number(o.open_interest) || 0,
      volume: Number(o.volume) || 0,
      bid: Number(o.bid) || 0,
      ask: Number(o.ask) || 0,
      theta: Number(o.theta) || 0,
      vega: Number(o.vega) || 0,
    })
  }
  return {
    symbol,
    spot,
    asOf: json.timestamp ?? new Date().toISOString(),
    iv30: Number.isFinite(Number(data.iv30)) ? Number(data.iv30) : undefined,
    iv30ChangePct: Number.isFinite(Number(data.iv30_change_percent))
      ? Number(data.iv30_change_percent)
      : undefined,
    options,
  }
}
