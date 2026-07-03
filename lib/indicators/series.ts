import type { TickerHistory, TickerTech } from "@/lib/types"

export function sma(values: number[], n: number): number | undefined {
  if (values.length < n) return undefined
  let sum = 0
  for (let i = values.length - n; i < values.length; i++) sum += values[i]
  return sum / n
}

/** RSI-14 with Wilder smoothing. */
export function rsi(values: number[], period = 14): number | undefined {
  if (values.length < period + 1) return undefined
  let gain = 0
  let loss = 0
  for (let i = 1; i <= period; i++) {
    const d = values[i] - values[i - 1]
    if (d > 0) gain += d
    else loss -= d
  }
  let avgGain = gain / period
  let avgLoss = loss / period
  for (let i = period + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1]
    avgGain = (avgGain * (period - 1) + Math.max(d, 0)) / period
    avgLoss = (avgLoss * (period - 1) + Math.max(-d, 0)) / period
  }
  if (avgLoss === 0) return 100
  const rs = avgGain / avgLoss
  return 100 - 100 / (1 + rs)
}

export function pctFrom52wHigh(closes: number[], last: number): number | undefined {
  if (!closes.length) return undefined
  const high = Math.max(...closes.slice(-252), last)
  if (high <= 0) return undefined
  return ((last - high) / high) * 100
}

export function returnOver(closes: number[], last: number, days: number): number | undefined {
  if (closes.length < days + 1) return undefined
  const base = closes[closes.length - 1 - days]
  if (!base) return undefined
  return ((last - base) / base) * 100
}

/** Trend considered broken: below 50d MA and the 50d MA itself is falling. */
export function trendBroken(closes: number[], last: number): boolean {
  const ma50now = sma(closes, 50)
  const ma50prior = sma(closes.slice(0, -10), 50)
  if (ma50now == null || ma50prior == null) return false
  return last < ma50now && ma50now < ma50prior
}

export function computeTech(h: TickerHistory): TickerTech {
  const { closes, last, prevClose } = h
  const sma21v = sma(closes, 21)
  const sma50v = sma(closes, 50)
  const sma200v = sma(closes, 200)
  return {
    symbol: h.symbol,
    last: round2(last),
    changePct1d:
      prevClose && prevClose > 0 ? round2(((last - prevClose) / prevClose) * 100) : undefined,
    sma21: round2(sma21v),
    sma50: round2(sma50v),
    sma200: round2(sma200v),
    rsi14: round2(rsi(closes)),
    pctFrom52wHigh: round2(pctFrom52wHigh(closes, last)),
    above21d: sma21v != null ? last > sma21v : undefined,
    above50d: sma50v != null ? last > sma50v : undefined,
    above200d: sma200v != null ? last > sma200v : undefined,
    trendBroken: trendBroken(closes, last),
    ret5d: round2(returnOver(closes, last, 5)),
    ret20d: round2(returnOver(closes, last, 20)),
  }
}

export function round2(n: number | undefined): number | undefined {
  return n == null || !Number.isFinite(n) ? undefined : Math.round(n * 100) / 100
}
