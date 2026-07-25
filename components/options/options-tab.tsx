"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "sonner"
import { MoreHorizontal, Plus } from "lucide-react"
import { OptionDialog } from "./option-dialog"
import { CloseDialog, RollDialog, AssignDialog } from "./action-dialogs"
import type {
  OptionMark,
  OptionPosition,
  OptionsIncome,
  PortfolioGreeks,
  SubPortfolio,
} from "@/lib/types"

type MarksPayload = {
  marks: OptionMark[]
  greeks?: PortfolioGreeks
  income?: OptionsIncome
  optionsRealized?: number
  fetchedAt: string
}

export function OptionsTab({
  subPortfolios,
  onPortfolioChanged,
}: {
  subPortfolios: SubPortfolio[]
  onPortfolioChanged: () => void
}) {
  const [options, setOptions] = useState<OptionPosition[]>([])
  const [marks, setMarks] = useState<MarksPayload | null>(null)
  const [newOpen, setNewOpen] = useState(false)
  const [editing, setEditing] = useState<OptionPosition | null>(null)
  const [closing, setClosing] = useState<OptionPosition | null>(null)
  const [rolling, setRolling] = useState<OptionPosition | null>(null)
  const [assigning, setAssigning] = useState<OptionPosition | null>(null)

  const load = useCallback(async () => {
    const res = await fetch("/api/portfolio/options")
    if (res.ok) setOptions((await res.json()).options ?? [])
    const m = await fetch("/api/options/marks")
    if (m.ok) setMarks(await m.json())
  }, [])

  useEffect(() => {
    load()
    const interval = setInterval(load, 15 * 60 * 1000)
    return () => clearInterval(interval)
  }, [load])

  const markById = useMemo(
    () => new Map((marks?.marks ?? []).map((m) => [m.positionId, m])),
    [marks],
  )

  const open = options.filter((o) => o.status === "open")
  const closed = options.filter((o) => o.status === "closed")

  // group open positions by strategy (ungrouped legs become singletons)
  const groups = useMemo(() => {
    const map = new Map<string, OptionPosition[]>()
    for (const o of open) {
      const key = o.strategyLabel || o.strategyId || `single-${o.id}`
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(o)
    }
    return [...map.entries()]
  }, [open])

  async function remove(id: string) {
    const res = await fetch(`/api/portfolio/options?id=${id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Deleted")
      refresh()
    } else toast.error("Delete failed")
  }

  function refresh() {
    load()
    onPortfolioChanged()
  }

  const g = marks?.greeks

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-xs text-muted-foreground">
          {marks?.fetchedAt && (
            <>Marks as of {new Date(marks.fetchedAt).toLocaleTimeString()} (CBOE delayed mid; intrinsic fallback)</>
          )}
        </div>
        <Button size="sm" onClick={() => setNewOpen(true)}>
          <Plus className="mr-1.5 h-4 w-4" /> New Option
        </Button>
      </div>

      {g && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <GreekStat label="Net Delta $" value={usd(g.netDeltaDollars)} tone={g.netDeltaDollars} />
          <GreekStat label="Theta / day" value={usd(g.thetaPerDay)} tone={g.thetaPerDay} />
          <GreekStat label="Vega $ (per IV pt)" value={usd(g.vegaDollars)} />
          <GreekStat
            label="Coverage"
            value={`${g.positionsMarked}/${g.positionsTotal} marked live`}
          />
        </div>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Open Positions</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {open.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No open option positions.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Position</TableHead>
                  <TableHead>Expiry</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Open</TableHead>
                  <TableHead className="text-right">Mark</TableHead>
                  <TableHead className="text-right">P&L</TableHead>
                  <TableHead className="text-right">Δ</TableHead>
                  <TableHead className="text-right">Θ</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {groups.map(([key, legs]) => {
                  const isGroup = legs.length > 1
                  const groupPnl = legs.reduce(
                    (s, l) => s + (markById.get(l.id)?.pnl ?? 0),
                    0,
                  )
                  return (
                    <GroupRows
                      key={key}
                      label={isGroup ? (legs[0].strategyLabel ?? "Strategy") : null}
                      groupPnl={isGroup ? groupPnl : null}
                      legs={legs}
                      markById={markById}
                      onEdit={setEditing}
                      onClose={setClosing}
                      onRoll={setRolling}
                      onAssign={setAssigning}
                      onDelete={remove}
                    />
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {marks?.income && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Premium Income (short options)</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            <div>
              <p className="text-xs text-muted-foreground">Collected YTD</p>
              <p className="text-xl font-semibold text-emerald-500">
                {usd(marks.income.ytdCollected)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Open short collateral</p>
              <p className="text-xl font-semibold">{usd(marks.income.openShortCollateral)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Annualized yield (approx.)</p>
              <p className="text-xl font-semibold">
                {marks.income.annualizedYieldPct != null
                  ? `${marks.income.annualizedYieldPct}%`
                  : "—"}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {closed.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              Closed Positions
              {marks?.optionsRealized != null && (
                <span className={`ml-2 text-sm font-normal ${tone(marks.optionsRealized)}`}>
                  realized {usd(marks.optionsRealized)}
                </span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Position</TableHead>
                  <TableHead>Opened</TableHead>
                  <TableHead>Closed</TableHead>
                  <TableHead className="text-right">Open prem.</TableHead>
                  <TableHead className="text-right">Close prem.</TableHead>
                  <TableHead className="text-right">Realized</TableHead>
                  <TableHead>Note</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {closed.map((o) => {
                  const mult = o.contracts * 100
                  const realized =
                    o.premium * mult * (o.side === "long" ? -1 : 1) +
                    (o.closePremium ?? 0) * mult * (o.side === "long" ? 1 : -1)
                  return (
                    <TableRow key={o.id}>
                      <TableCell className="font-mono font-medium">{describe(o)}</TableCell>
                      <TableCell className="font-mono text-xs">{o.openDate}</TableCell>
                      <TableCell className="font-mono text-xs">{o.closeDate}</TableCell>
                      <TableCell className="text-right font-mono">{o.premium.toFixed(2)}</TableCell>
                      <TableCell className="text-right font-mono">
                        {o.closePremium?.toFixed(2) ?? "—"}
                      </TableCell>
                      <TableCell className={`text-right font-mono ${tone(realized)}`}>
                        {usd(realized)}
                      </TableCell>
                      <TableCell className="max-w-48 truncate text-xs text-muted-foreground">
                        {o.assignedTradeId ? "Assigned → stock trade" : o.rolledToId ? "Rolled" : o.note}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <OptionDialog
        open={newOpen || !!editing}
        onOpenChange={(o) => {
          if (!o) {
            setNewOpen(false)
            setEditing(null)
          }
        }}
        subPortfolios={subPortfolios}
        editing={editing}
        onSaved={refresh}
      />
      {/* key remounts each dialog per target position so form state never
          leaks from one position (or a canceled attempt) into the next */}
      <CloseDialog
        key={`close-${closing?.id ?? "none"}`}
        position={closing}
        onOpenChange={(o) => !o && setClosing(null)}
        onDone={refresh}
      />
      <RollDialog
        key={`roll-${rolling?.id ?? "none"}`}
        position={rolling}
        onOpenChange={(o) => !o && setRolling(null)}
        onDone={refresh}
      />
      <AssignDialog
        key={`assign-${assigning?.id ?? "none"}`}
        position={assigning}
        subPortfolios={subPortfolios}
        onOpenChange={(o) => !o && setAssigning(null)}
        onDone={refresh}
      />
    </div>
  )
}

function GroupRows({
  label,
  groupPnl,
  legs,
  markById,
  onEdit,
  onClose,
  onRoll,
  onAssign,
  onDelete,
}: {
  label: string | null
  groupPnl: number | null
  legs: OptionPosition[]
  markById: Map<string, OptionMark>
  onEdit: (p: OptionPosition) => void
  onClose: (p: OptionPosition) => void
  onRoll: (p: OptionPosition) => void
  onAssign: (p: OptionPosition) => void
  onDelete: (id: string) => void
}) {
  return (
    <>
      {label && (
        <TableRow className="bg-muted/30 hover:bg-muted/30">
          <TableCell colSpan={5} className="py-1.5 text-xs font-medium">
            {label} <Badge variant="outline" className="ml-1 text-[10px]">{legs.length} legs</Badge>
          </TableCell>
          <TableCell className={`py-1.5 text-right font-mono text-xs ${tone(groupPnl)}`}>
            {groupPnl != null ? usd(groupPnl) : ""}
          </TableCell>
          <TableCell colSpan={3} />
        </TableRow>
      )}
      {legs.map((o) => {
        const m = markById.get(o.id)
        return (
          <TableRow key={o.id}>
            <TableCell className="font-mono font-medium">
              {describe(o)}
              {m && (
                <Badge
                  variant="outline"
                  className="ml-2 text-[10px] text-muted-foreground"
                  title={m.method === "mid" ? `bid ${m.bid} / ask ${m.ask}` : "no live quote — intrinsic value"}
                >
                  {m.method}
                </Badge>
              )}
            </TableCell>
            <TableCell className="font-mono text-xs">{o.expiry}</TableCell>
            <TableCell className="text-right font-mono">{o.contracts}</TableCell>
            <TableCell className="text-right font-mono">{o.premium.toFixed(2)}</TableCell>
            <TableCell className="text-right font-mono">{m?.mid?.toFixed(2) ?? "—"}</TableCell>
            <TableCell className={`text-right font-mono ${tone(m?.pnl)}`}>
              {m?.pnl != null ? `${usd(m.pnl)}${m.pnlPct != null ? ` (${m.pnlPct}%)` : ""}` : "—"}
            </TableCell>
            <TableCell className="text-right font-mono text-xs">
              {m?.delta != null ? m.delta.toFixed(2) : "—"}
            </TableCell>
            <TableCell className="text-right font-mono text-xs">
              {m?.theta != null ? m.theta.toFixed(3) : "—"}
            </TableCell>
            <TableCell>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-7 w-7">
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => onClose(o)}>Close</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onRoll(o)}>Roll</DropdownMenuItem>
                  {o.side === "short" && (
                    <DropdownMenuItem onClick={() => onAssign(o)}>Assignment…</DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => onEdit(o)}>Edit</DropdownMenuItem>
                  <DropdownMenuItem className="text-destructive" onClick={() => onDelete(o.id)}>
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </TableCell>
          </TableRow>
        )
      })}
    </>
  )
}

function GreekStat({ label, value, tone: t }: { label: string; value: string; tone?: number }) {
  return (
    <Card>
      <CardContent className="pt-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`text-lg font-semibold ${tone(t)}`}>{value}</p>
      </CardContent>
    </Card>
  )
}

function describe(p: OptionPosition) {
  return `${p.side === "short" ? "-" : ""}${p.underlying} ${p.strike}${p.type === "call" ? "C" : "P"}`
}

function tone(n?: number | null): string {
  if (n == null) return ""
  return n > 0 ? "text-emerald-500" : n < 0 ? "text-red-500" : ""
}

function usd(n: number): string {
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  })
}
