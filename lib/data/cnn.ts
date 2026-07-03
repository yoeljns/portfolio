/** CNN Fear & Greed index (unofficial endpoint; needs browser-like headers). */

export type FearGreed = {
  score: number
  rating: string
  prevClose?: number
  oneWeekAgo?: number
  oneMonthAgo?: number
  oneYearAgo?: number
}

export async function getFearGreed(): Promise<FearGreed> {
  const res = await fetch(
    "https://production.dataviz.cnn.io/index/fearandgreed/graphdata",
    {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
        Accept: "application/json",
        Referer: "https://edition.cnn.com/",
        Origin: "https://edition.cnn.com",
      },
      cache: "no-store",
    },
  )
  if (!res.ok) throw new Error(`CNN F&G HTTP ${res.status}`)
  const json = await res.json()
  const fg = json?.fear_and_greed
  if (typeof fg?.score !== "number") throw new Error("CNN F&G unexpected shape")
  return {
    score: Math.round(fg.score * 10) / 10,
    rating: fg.rating ?? "unknown",
    prevClose: fg.previous_close,
    oneWeekAgo: fg.previous_1_week,
    oneMonthAgo: fg.previous_1_month,
    oneYearAgo: fg.previous_1_year,
  }
}
