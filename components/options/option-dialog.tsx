"use client"

import { useEffect, useState } from "react"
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

type Draft = {
  underlying: string
  type: "call" | "put"
  side: "long" | "short"
  strike: string
  expiry: string
  contracts: string
  premium: string
  openDate: string
  strategyLabel: string
  subPortfolioId: string
  note: string
}

const empty = (subs: SubPortfolio[]): Draft => ({
  underlying: "",
  type: "call",
  side: "long",
  strike: "",
  expiry: "",
  contracts: "1",
  premium: "",
  openDate: new Date().toISOString().slice(0, 10),
  strategyLabel: "",
  subPortfolioId: subs[0]?.id ?? "",
  note: "",
})

export function OptionDialog({
  open,
  onOpenChange,
  subPortfolios,
  editing,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  subPortfolios: SubPortfolio[]
  editing?: OptionPosition | null
  onSaved: () => void
}) {
  const [form, setForm] = useState<Draft>(empty(subPortfolios))
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (editing) {
      setForm({
        underlying: editing.underlying,
        type: editing.type,
        side: editing.side,
        strike: String(editing.strike),
        expiry: editing.expiry,
        contracts: String(editing.contracts),
        premium: String(editing.premium),
        openDate: editing.openDate,
        strategyLabel: editing.strategyLabel ?? "",
        subPortfolioId: editing.subPortfolioId ?? subPortfolios[0]?.id ?? "",
        note: editing.note ?? "",
      })
    } else {
      setForm(empty(subPortfolios))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, open])

  async function save() {
    const payload = {
      underlying: form.underlying.toUpperCase(),
      type: form.type,
      side: form.side,
      strike: Number(form.strike),
      expiry: form.expiry,
      contracts: Number(form.contracts),
      premium: Number(form.premium),
      openDate: form.openDate,
      strategyLabel: form.strategyLabel || undefined,
      subPortfolioId: form.subPortfolioId || undefined,
      note: form.note || undefined,
    }
    if (!payload.underlying || !payload.strike || !payload.expiry || !payload.contracts) {
      toast.error("Underlying, strike, expiry, and contracts are required")
      return
    }
    setBusy(true)
    const res = editing
      ? await fetch("/api/portfolio/options", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: editing.id, action: "edit", fields: payload }),
        })
      : await fetch("/api/portfolio/options", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
    setBusy(false)
    if (res.ok) {
      toast.success(editing ? "Position updated" : "Position opened")
      onOpenChange(false)
      onSaved()
    } else {
      const j = await res.json().catch(() => ({}))
      toast.error(j.error ?? "Save failed")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit Option Position" : "New Option Position"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-1">
              <Label>Underlying</Label>
              <Input
                value={form.underlying}
                onChange={(e) => setForm({ ...form, underlying: e.target.value.toUpperCase() })}
                placeholder="NVDA"
              />
            </div>
            <div>
              <Label>Type</Label>
              <Select value={form.type} onValueChange={(v: "call" | "put") => setForm({ ...form, type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="call">Call</SelectItem>
                  <SelectItem value="put">Put</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Side</Label>
              <Select value={form.side} onValueChange={(v: "long" | "short") => setForm({ ...form, side: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="long">Long (bought)</SelectItem>
                  <SelectItem value="short">Short (sold)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>Strike</Label>
              <Input type="number" value={form.strike} onChange={(e) => setForm({ ...form, strike: e.target.value })} />
            </div>
            <div>
              <Label>Expiry</Label>
              <Input type="date" value={form.expiry} onChange={(e) => setForm({ ...form, expiry: e.target.value })} />
            </div>
            <div>
              <Label>Contracts</Label>
              <Input type="number" value={form.contracts} onChange={(e) => setForm({ ...form, contracts: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Premium (per share)</Label>
              <Input type="number" value={form.premium} onChange={(e) => setForm({ ...form, premium: e.target.value })} placeholder="6.50" />
            </div>
            <div>
              <Label>Open date</Label>
              <Input type="date" value={form.openDate} onChange={(e) => setForm({ ...form, openDate: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Strategy label (optional)</Label>
              <Input
                value={form.strategyLabel}
                onChange={(e) => setForm({ ...form, strategyLabel: e.target.value })}
                placeholder="NVDA Sep collar"
              />
            </div>
            <div>
              <Label>Book (for assignment)</Label>
              <Select value={form.subPortfolioId} onValueChange={(v) => setForm({ ...form, subPortfolioId: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {subPortfolios.map((sp) => (
                    <SelectItem key={sp.id} value={sp.id}>{sp.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Note (optional)</Label>
            <Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </div>
          <p className="text-xs text-muted-foreground">
            Legs with the same strategy label are grouped and P&L'd together
            (spreads, collars, straddles).
          </p>
          <Button onClick={save} disabled={busy}>
            {busy ? "Saving…" : editing ? "Save changes" : "Open position"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
