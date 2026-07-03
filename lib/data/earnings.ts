/**
 * Upcoming earnings dates per holding, via Yahoo quoteSummary calendarEvents.
 * This endpoint needs the cookie+crumb dance; failures degrade to "unknown".
 */

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"

let cachedCrumb: { cookie: string; crumb: string } | null = null

async function getCrumb(): Promise<{ cookie: string; crumb: string }> {
  if (cachedCrumb) return cachedCrumb
  const res = await fetch("https://fc.yahoo.com", {
    headers: { "User-Agent": UA },
    redirect: "manual",
    cache: "no-store",
  })
  const cookie = res.headers.get("set-cookie")?.split(";")[0]
  if (!cookie) throw new Error("Yahoo cookie unavailable")
  const crumbRes = await fetch("https://query1.finance.yahoo.com/v1/test/getcrumb", {
    headers: { "User-Agent": UA, Cookie: cookie },
    cache: "no-store",
  })
  const crumb = (await crumbRes.text()).trim()
  if (!crumbRes.ok || !crumb || crumb.includes("<")) throw new Error("Yahoo crumb unavailable")
  cachedCrumb = { cookie, crumb }
  return cachedCrumb
}

export async function getEarningsDate(
  ticker: string,
): Promise<{ ticker: string; date?: string; note?: string }> {
  try {
    const { cookie, crumb } = await getCrumb()
    const res = await fetch(
      `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(ticker)}?modules=calendarEvents&crumb=${encodeURIComponent(crumb)}`,
      { headers: { "User-Agent": UA, Cookie: cookie }, cache: "no-store" },
    )
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const json = await res.json()
    const earnings = json?.quoteSummary?.result?.[0]?.calendarEvents?.earnings
    const raw = earnings?.earningsDate?.[0]?.raw
    if (!raw) return { ticker, note: "no upcoming earnings date found" }
    return { ticker, date: new Date(raw * 1000).toISOString().slice(0, 10) }
  } catch {
    return { ticker, note: "earnings date unavailable" }
  }
}

export async function getEarningsCalendar(
  tickers: string[],
): Promise<{ ticker: string; date?: string; note?: string }[]> {
  const out: { ticker: string; date?: string; note?: string }[] = []
  for (const t of [...new Set(tickers)]) {
    out.push(await getEarningsDate(t))
  }
  return out
}
