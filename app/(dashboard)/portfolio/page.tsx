"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { toast } from "sonner"
import { RefreshCw, Trash2 } from "lucide-react"
import { TradeDialog } from "@/components/trade-dialog"
import { computePositions, enrichWithQuotes, summarize, optionPnl } from "@/lib/portfolio/analytics"
import type { PortfolioData, Position, Quote, Trade } from "@/lib/types"

export default function PortfolioPage() {
  const [data, setData] = useState<PortfolioData | null>(null)
  const [trades, setTrades] = useState<Trade[]>([])
  const [quotes, setQuotes] = useState<Quote[]>([])
  const [quotesAt, setQuotesAt] = useState<string>("")
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const [hRes, tRes] = await Promise.all([
      fetch("/api/portfolio/holdings"),
      fetch("/api/portfolio/trades"),
    ])
    if (hRes.ok) setData(await hRes.json())
    if (tRes.ok) setTrades((await tRes.json()).trades)
    setLoading(false)
  }, [])

  const refreshQuotes = useCallback(async (force = false) => {
    const res = await fetch(`/api/quotes${force ? "?force=1" : ""}`)
    if (res.ok) {
      const json = await res.json()
      setQuotes(json.quotes ?? [])
      setQuotesAt(json.fetchedAt ?? "")
    }
  }, [])

  useEffect(() => {
    load()
    refreshQuotes()
    // The video's system refreshes prices every 15 minutes — same here.
    const interval = setInterval(() => refreshQuotes(), 15 * 60 * 1000)
    const onFocus = () => refreshQuotes()
    window.addEventListener("focus", onFocus)
    return () => {
      clearInterval(interval)
      window.removeEventListener("focus", onFocus)
    }
  }, [load, refreshQuotes])

  const positions = useMemo(
    () => enrichWithQuotes(computePositions(trades), quotes),
    [trades, quotes],
  )
  const summary = useMemo(
    () => (data ? summarize(positions, data) : null),
    [positions, data],
  )
  const quoteMap = useMemo(
    () => new Map(quotes.map((q) => [q.symbol.toUpperCase(), q])),
    [quotes],
  )

  async function deleteTrade(id: string) {
    const res = await fetch(`/api/portfolio/trades?id=${id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Trade deleted")
      load()
    } else toast.error("Delete failed")
  }

  if (loading) {
    return <div className="p-10 text-center text-muted-foreground">Loading portfolio…</div>
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Portfolio</h1>
        <div className="flex items-center gap-2">
          {quotesAt && (
            <span className="text-xs text-muted-foreground">
              Prices as of {new Date(quotesAt).toLocaleTimeString()} (15-min refresh)
            </span>
          )}
          <Button variant="outline" size="sm" onClick={() => refreshQuotes(true)}>
            <RefreshCw className="mr-1.5 h-4 w-4" /> Refresh
          </Button>
          <TradeDialog subPortfolios={data?.subPortfolios ?? []} onSaved={load} />
        </div>
      </div>

      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Total Value" value={fmtUsd(summary.totalValue)} />
          <StatCard
            label="Unrealized P&L"
            value={fmtUsd(summary.totalUnrealized)}
            tone={summary.totalUnrealized}
          />
          <StatCard
            label="Realized P&L"
            value={fmtUsd(summary.totalRealized)}
            tone={summary.totalRealized}
          />
          <StatCard
            label="Day Change"
            value={summary.dayChangePct != null ? `${summary.dayChangePct.toFixed(2)}%` : "—"}
            tone={summary.dayChangePct}
          />
        </div>
      )}

      <Tabs defaultValue="holdings">
        <TabsList>
          <TabsTrigger value="holdings">Holdings</TabsTrigger>
          <TabsTrigger value="subs">Sub-portfolios</TabsTrigger>
          <TabsTrigger value="trades">Trade Log</TabsTrigger>
          <TabsTrigger value="options">Options</TabsTrigger>
        </TabsList>

        <TabsContent value="holdings">
          <Card>
            <CardContent className="pt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ticker</TableHead>
                    <TableHead>Book</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Avg Cost</TableHead>
                    <TableHead className="text-right">Last</TableHead>
                    <TableHead className="text-right">Day</TableHead>
                    <TableHead className="text-right">Value</TableHead>
                    <TableHead className="text-right">Unrealized</TableHead>
                    <TableHead className="text-right">Realized</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {positions
                    .filter((p) => p.quantity > 0)
                    .map((p) => (
                      <TableRow key={`${p.ticker}-${p.subPortfolioId}`}>
                        <TableCell className="font-mono font-medium">
                          {p.ticker}
                          {data?.tickerMeta[p.ticker]?.theme && (
                            <Badge variant="outline" className="ml-2 text-[10px]">
                              {data.tickerMeta[p.ticker].theme}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {data?.subPortfolios.find((s) => s.id === p.subPortfolioId)?.name ??
                            p.subPortfolioId}
                        </TableCell>
                        <TableCell className="text-right font-mono">{p.quantity}</TableCell>
                        <TableCell className="text-right font-mono">{p.avgCost.toFixed(2)}</TableCell>
                        <TableCell className="text-right font-mono">
                          {p.last?.toFixed(2) ?? "—"}
                        </TableCell>
                        <TableCell className={`text-right font-mono ${toneClass(p.dayChangePct)}`}>
                          {p.dayChangePct != null ? `${p.dayChangePct.toFixed(2)}%` : "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {p.marketValue != null ? fmtUsd(p.marketValue) : "—"}
                        </TableCell>
                        <TableCell className={`text-right font-mono ${toneClass(p.unrealizedPnl)}`}>
                          {p.unrealizedPnl != null
                            ? `${fmtUsd(p.unrealizedPnl)} (${p.unrealizedPnlPct?.toFixed(1)}%)`
                            : "—"}
                        </TableCell>
                        <TableCell className={`text-right font-mono ${toneClass(p.realizedPnl)}`}>
                          {fmtUsd(p.realizedPnl)}
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
              {positions.filter((p) => p.quantity > 0).length === 0 && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No open positions. Add a trade to get started, or run <code>pnpm seed</code>{" "}
                  for sample data.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="subs">
          <div className="grid gap-3 md:grid-cols-3">
            {summary?.bySubPortfolio.map((sp) => (
              <Card key={sp.id}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">{sp.name}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Value</span>
                    <span className="font-mono">{fmtUsd(sp.value)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Unrealized</span>
                    <span className={`font-mono ${toneClass(sp.unrealized)}`}>
                      {fmtUsd(sp.unrealized)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Realized</span>
                    <span className={`font-mono ${toneClass(sp.realized)}`}>
                      {fmtUsd(sp.realized)}
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="trades">
          <Card>
            <CardContent className="pt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Ticker</TableHead>
                    <TableHead>Side</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Price</TableHead>
                    <TableHead>Book</TableHead>
                    <TableHead>Note</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...trades].reverse().map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="font-mono text-xs">{t.date}</TableCell>
                      <TableCell className="font-mono font-medium">{t.ticker}</TableCell>
                      <TableCell>
                        <Badge
                          className={`border-0 ${
                            t.side === "buy"
                              ? "bg-emerald-500/15 text-emerald-500"
                              : "bg-red-500/15 text-red-500"
                          }`}
                        >
                          {t.side}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono">{t.quantity}</TableCell>
                      <TableCell className="text-right font-mono">{t.price.toFixed(2)}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {data?.subPortfolios.find((s) => s.id === t.subPortfolioId)?.name ??
                          t.subPortfolioId}
                      </TableCell>
                      <TableCell className="max-w-40 truncate text-xs text-muted-foreground">
                        {t.note}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground"
                          onClick={() => deleteTrade(t.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="options">
          <Card>
            <CardContent className="pt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Position</TableHead>
                    <TableHead>Expiry</TableHead>
                    <TableHead className="text-right">Contracts</TableHead>
                    <TableHead className="text-right">Premium</TableHead>
                    <TableHead className="text-right">P&L (intrinsic)</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Note</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.options ?? []).map((o) => {
                    const pnl = optionPnl(o, quoteMap.get(o.underlying.toUpperCase())?.price)
                    return (
                      <TableRow key={o.id}>
                        <TableCell className="font-mono font-medium">
                          {o.side === "short" ? "-" : ""}
                          {o.underlying} {o.strike}
                          {o.type === "call" ? "C" : "P"}
                        </TableCell>
                        <TableCell className="font-mono text-xs">{o.expiry}</TableCell>
                        <TableCell className="text-right font-mono">{o.contracts}</TableCell>
                        <TableCell className="text-right font-mono">{o.premium.toFixed(2)}</TableCell>
                        <TableCell className={`text-right font-mono ${toneClass(pnl.pnl)}`}>
                          {pnl.pnl != null ? fmtUsd(pnl.pnl) : "—"}
                        </TableCell>
                        <TableCell>
                          <Badge variant={o.status === "open" ? "default" : "secondary"}>
                            {o.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-40 truncate text-xs text-muted-foreground">
                          {o.note}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
              {(data?.options ?? []).length === 0 && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No option positions. Edit holdings data in Settings to add them.
                </p>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                Open option P&L is marked at intrinsic value only (no free live options quotes
                for arbitrary positions).
              </p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}

function StatCard({ label, value, tone }: { label: string; value: string; tone?: number }) {
  return (
    <Card>
      <CardContent className="pt-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`text-xl font-semibold ${toneClass(tone)}`}>{value}</p>
      </CardContent>
    </Card>
  )
}

function toneClass(n?: number | null): string {
  if (n == null) return ""
  return n > 0 ? "text-emerald-500" : n < 0 ? "text-red-500" : ""
}

function fmtUsd(n: number): string {
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  })
}
