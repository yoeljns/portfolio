import { getHistory } from "./yahoo"
import { getFredSeries } from "./fred"

/**
 * Market-implied Fed rate path — an APPROXIMATION of CME FedWatch built from
 * the front-month 30-Day Fed Funds futures (ZQ=F): implied rate = 100 − price.
 * CME FedWatch itself has no free API.
 */

export type RatePath = {
  impliedRate?: number
  effr?: number
  impliedCutsBps?: number
  note: string
}

export async function getRatePath(): Promise<RatePath> {
  const [zq, effrObs] = await Promise.allSettled([
    getHistory("ZQ=F", "5d", "1d"),
    getFredSeries("EFFR", 5),
  ])
  const impliedRate =
    zq.status === "fulfilled" ? Math.round((100 - zq.value.last) * 100) / 100 : undefined
  const effr =
    effrObs.status === "fulfilled" ? effrObs.value[0].value : undefined
  let impliedCutsBps: number | undefined
  if (impliedRate != null && effr != null) {
    impliedCutsBps = Math.round((effr - impliedRate) * 100)
  }
  if (impliedRate == null && effr == null) throw new Error("Rate path sources failed")
  return {
    impliedRate,
    effr,
    impliedCutsBps,
    note: "Approximation from front-month ZQ fed funds futures (100 − price) vs EFFR. Not CME FedWatch.",
  }
}
