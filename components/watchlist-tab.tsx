"use client"

import { useCallback, useEffect, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { toast } from "sonner"
import { Plus, Trash2, Target } from "lucide-react"
import type { WatchlistItem, Quote } from "@/lib/types"

export function WatchlistTab({ quotes }: { quotes: Quote[] }) {
  const [items, setItems] = useState<WatchlistItem[]>([])
  const [ticker, setTicker] = useState("")
  const [target, setTarget] = useState("")
  const [note, setNote] = useState("")

  const load = useCallback(async () => {
    const res = await fetch("/api/watchlist")
    if (res.ok) setItems((await res.json()).items ?? [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const quoteMap = new Map(quotes.map((q) => [q.symbol.toUpperCase(), q]))

  async function add() {
    if (!ticker) return
    const res = await fetch("/api/watchlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticker,
        targetPrice: target ? Number(target) : undefined,
        note: note || undefined,
      }),
    })
    if (res.ok) {
      toast.success(`${ticker.toUpperCase()} added to watchlist`)
      setTicker("")
      setTarget("")
      setNote("")
      load()
    } else {
      const j = await res.json().catch(() => ({}))
      toast.error(j.error ?? "Add failed")
    }
  }

  async function remove(t: string) {
    const res = await fetch(`/api/watchlist?ticker=${t}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(`${t} removed`)
      load()
    }
  }

  return (
    <Card>
      <CardContent className="space-y-4 pt-4">
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label className="text-xs text-muted-foreground">Ticker</label>
            <Input
              className="w-28"
              value={ticker}
              onChange={(e) => setTicker(e.target.value.toUpperCase())}
              placeholder="PLTR"
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Target price (opt.)</label>
            <Input
              className="w-32"
              type="number"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </div>
          <div className="flex-1 min-w-40">
            <label className="text-xs text-muted-foreground">Note (opt.)</label>
            <Input value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <Button size="sm" onClick={add}>
            <Plus className="mr-1 h-4 w-4" /> Watch
          </Button>
        </div>

        {items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No watched tickers yet. Watchlist names get technicals, news, and setup
            scanning in the daily reports.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ticker</TableHead>
                  <TableHead className="text-right">Last</TableHead>
                  <TableHead className="text-right">Day</TableHead>
                  <TableHead className="text-right">Target</TableHead>
                  <TableHead className="text-right">To target</TableHead>
                  <TableHead>Note</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((i) => {
                  const q = quoteMap.get(i.ticker)
                  const dist =
                    q && i.targetPrice
                      ? ((i.targetPrice - q.price) / q.price) * 100
                      : undefined
                  const hit = q && i.targetPrice != null && q.price <= i.targetPrice
                  return (
                    <TableRow key={i.ticker}>
                      <TableCell className="font-mono font-medium">
                        {i.ticker}
                        {hit && (
                          <Badge className="ml-2 border-0 bg-emerald-500/15 text-emerald-500">
                            <Target className="mr-1 h-3 w-3" /> at target
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {q?.price?.toFixed(2) ?? "—"}
                      </TableCell>
                      <TableCell
                        className={`text-right font-mono ${
                          (q?.changePct ?? 0) > 0
                            ? "text-emerald-500"
                            : (q?.changePct ?? 0) < 0
                              ? "text-red-500"
                              : ""
                        }`}
                      >
                        {q?.changePct != null ? `${q.changePct.toFixed(2)}%` : "—"}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {i.targetPrice?.toFixed(2) ?? "—"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {dist != null ? `${dist.toFixed(1)}%` : "—"}
                      </TableCell>
                      <TableCell className="max-w-48 truncate text-xs text-muted-foreground">
                        {i.note}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground"
                          onClick={() => remove(i.ticker)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
