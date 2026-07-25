"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { toast } from "sonner"
import type { OptionPosition, SubPortfolio } from "@/lib/types"

function describe(p: OptionPosition) {
  return `${p.side === "short" ? "-" : ""}${p.contracts}x ${p.underlying} ${p.strike}${p.type === "call" ? "C" : "P"} ${p.expiry}`
}

export function CloseDialog({
  position,
  onOpenChange,
  onDone,
}: {
  position: OptionPosition | null
  onOpenChange: (o: boolean) => void
  onDone: () => void
}) {
  const [premium, setPremium] = useState("")
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [busy, setBusy] = useState(false)

  async function close() {
    if (!position) return
    setBusy(true)
    const res = await fetch("/api/portfolio/options", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: position.id,
        action: "close",
        closePremium: Number(premium || 0),
        closeDate: date,
      }),
    })
    setBusy(false)
    if (res.ok) {
      toast.success("Position closed")
      onOpenChange(false)
      setPremium("")
      onDone()
    } else toast.error("Close failed")
  }

  return (
    <Dialog open={!!position} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Close {position ? describe(position) : ""}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <div>
            <Label>Closing premium (per share; 0 if expired worthless)</Label>
            <Input type="number" value={premium} onChange={(e) => setPremium(e.target.value)} />
          </div>
          <div>
            <Label>Close date</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <Button onClick={close} disabled={busy}>
            {busy ? "Closing…" : "Close position"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function RollDialog({
  position,
  onOpenChange,
  onDone,
}: {
  position: OptionPosition | null
  onOpenChange: (o: boolean) => void
  onDone: () => void
}) {
  const [closePremium, setClosePremium] = useState("")
  const [strike, setStrike] = useState("")
  const [expiry, setExpiry] = useState("")
  const [premium, setPremium] = useState("")
  const [busy, setBusy] = useState(false)

  async function roll() {
    if (!position) return
    if (!strike || !expiry) {
      toast.error("New strike and expiry required")
      return
    }
    setBusy(true)
    const res = await fetch("/api/portfolio/options", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: position.id,
        action: "roll",
        closePremium: Number(closePremium || 0),
        newLeg: {
          underlying: position.underlying,
          type: position.type,
          side: position.side,
          strike: Number(strike),
          expiry,
          contracts: position.contracts,
          premium: Number(premium || 0),
          openDate: new Date().toISOString().slice(0, 10),
          strategyLabel: position.strategyLabel,
          subPortfolioId: position.subPortfolioId,
          note: `Rolled from ${position.strike}${position.type === "call" ? "C" : "P"} ${position.expiry}`,
        },
      }),
    })
    setBusy(false)
    if (res.ok) {
      toast.success("Rolled")
      onOpenChange(false)
      onDone()
    } else toast.error("Roll failed")
  }

  return (
    <Dialog open={!!position} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Roll {position ? describe(position) : ""}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <div>
            <Label>Buy/sell-to-close premium on old leg</Label>
            <Input type="number" value={closePremium} onChange={(e) => setClosePremium(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>New strike</Label>
              <Input type="number" value={strike} onChange={(e) => setStrike(e.target.value)} />
            </div>
            <div>
              <Label>New expiry</Label>
              <Input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
            </div>
          </div>
          <div>
            <Label>New leg premium (per share)</Label>
            <Input type="number" value={premium} onChange={(e) => setPremium(e.target.value)} />
          </div>
          <Button onClick={roll} disabled={busy}>
            {busy ? "Rolling…" : "Roll position"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function AssignDialog({
  position,
  subPortfolios,
  onOpenChange,
  onDone,
}: {
  position: OptionPosition | null
  subPortfolios: SubPortfolio[]
  onOpenChange: (o: boolean) => void
  onDone: () => void
}) {
  const [sub, setSub] = useState<string>("")
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [busy, setBusy] = useState(false)

  const effectiveSub = sub || position?.subPortfolioId || subPortfolios[0]?.id

  async function assign() {
    if (!position) return
    setBusy(true)
    const res = await fetch("/api/portfolio/options", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: position.id,
        action: "assign",
        subPortfolioId: effectiveSub,
        date,
      }),
    })
    setBusy(false)
    if (res.ok) {
      toast.success("Assigned — stock trade recorded")
      onOpenChange(false)
      onDone()
    } else {
      const j = await res.json().catch(() => ({}))
      toast.error(j.error ?? "Assignment failed")
    }
  }

  if (!position) return null
  const isPut = position.type === "put"
  return (
    <Dialog open={!!position} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Assignment: {describe(position)}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 text-sm">
          <p className="rounded-lg bg-muted/50 p-3">
            This records a{" "}
            <span className="font-medium">{isPut ? "BUY" : "SELL"}</span> of{" "}
            <span className="font-mono">{position.contracts * 100} {position.underlying}</span>{" "}
            at <span className="font-mono">{position.strike}</span> and closes the option
            at 0.00 premium.
          </p>
          <div>
            <Label>Book for the stock trade</Label>
            <Select value={effectiveSub} onValueChange={setSub}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {subPortfolios.map((sp) => (
                  <SelectItem key={sp.id} value={sp.id}>{sp.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Assignment date</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <Button onClick={assign} disabled={busy}>
            {busy ? "Recording…" : "Record assignment"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
