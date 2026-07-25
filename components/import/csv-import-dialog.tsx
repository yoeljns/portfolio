"use client"

import { useMemo, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { toast } from "sonner"
import { Upload } from "lucide-react"
import { parseCsv } from "@/lib/import/csv"
import {
  autoMapColumns,
  detectPreset,
  findHeaderRow,
  rowsToDrafts,
  type ColumnMapping,
  type DraftTrade,
} from "@/lib/import/detect"
import type { SubPortfolio } from "@/lib/types"

const FIELDS: (keyof ColumnMapping)[] = ["date", "ticker", "side", "quantity", "price"]

export function CsvImportDialog({
  subPortfolios,
  onImported,
}: {
  subPortfolios: SubPortfolio[]
  onImported: () => void
}) {
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<string[][]>([])
  const [headerIdx, setHeaderIdx] = useState(0)
  const [mapping, setMapping] = useState<ColumnMapping>({})
  const [preset, setPreset] = useState<string>("")
  const [sub, setSub] = useState(subPortfolios[0]?.id ?? "")
  const [importOptions, setImportOptions] = useState(true)
  const [busy, setBusy] = useState(false)

  const header = rows[headerIdx] ?? []
  const drafts: DraftTrade[] = useMemo(
    () => (rows.length ? rowsToDrafts(rows, headerIdx, mapping) : []),
    [rows, headerIdx, mapping],
  )
  const valid = drafts.filter((d) => !d.issues)
  const stockDrafts = valid.filter((d) => !d.option)
  const optionDrafts = valid.filter((d) => d.option)

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const text = await file.text()
    const parsed = parseCsv(text)
    if (parsed.length < 2) {
      toast.error("Couldn't parse any rows from that file")
      return
    }
    const hIdx = findHeaderRow(parsed)
    setRows(parsed)
    setHeaderIdx(hIdx)
    setMapping(autoMapColumns(parsed[hIdx]))
    setPreset(detectPreset(parsed[hIdx]))
  }

  async function doImport() {
    if (!sub) {
      toast.error("Pick a sub-portfolio")
      return
    }
    setBusy(true)
    const res = await fetch("/api/portfolio/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subPortfolioId: sub,
        trades: stockDrafts.map(({ option, issues, ...t }) => t),
        options: importOptions
          ? optionDrafts.map((d) => ({
              underlying: d.option!.underlying,
              type: d.option!.type,
              side: d.side === "buy" ? "long" : "short",
              strike: d.option!.strike,
              expiry: d.option!.expiry,
              contracts: d.quantity,
              premium: d.price,
              openDate: d.date,
            }))
          : [],
      }),
    })
    setBusy(false)
    const j = await res.json().catch(() => ({}))
    if (res.ok) {
      toast.success(
        `Imported ${j.imported} trades${j.optionsImported ? ` + ${j.optionsImported} options` : ""}${j.skipped ? ` (${j.skipped} duplicates skipped)` : ""}`,
      )
      setOpen(false)
      setRows([])
      onImported()
    } else {
      toast.error(j.error ?? "Import failed")
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Upload className="mr-1.5 h-4 w-4" /> Import CSV
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Import trades from broker CSV</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <Label>CSV file</Label>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={onFile}
                className="block text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-sm file:text-primary-foreground"
              />
            </div>
            <div>
              <Label>Into sub-portfolio</Label>
              <Select value={sub} onValueChange={setSub}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {subPortfolios.map((sp) => (
                    <SelectItem key={sp.id} value={sp.id}>
                      {sp.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {preset && (
              <Badge variant="outline" className="mb-2">
                format: {preset}
              </Badge>
            )}
          </div>

          {rows.length > 0 && (
            <>
              <div>
                <Label className="mb-1 block">Column mapping (auto-detected — adjust if wrong)</Label>
                <div className="flex flex-wrap gap-2">
                  {FIELDS.map((f) => (
                    <div key={f} className="flex items-center gap-1">
                      <span className="text-xs capitalize text-muted-foreground">{f}</span>
                      <Select
                        value={mapping[f] != null ? String(mapping[f]) : "none"}
                        onValueChange={(v) =>
                          setMapping({ ...mapping, [f]: v === "none" ? undefined : Number(v) })
                        }
                      >
                        <SelectTrigger className="h-8 w-36 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">—</SelectItem>
                          {header.map((h, i) => (
                            <SelectItem key={i} value={String(i)}>
                              {h || `col ${i + 1}`}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ))}
                </div>
              </div>

              <div className="text-sm">
                <span className="font-medium">{stockDrafts.length}</span> stock trades,{" "}
                <span className="font-medium">{optionDrafts.length}</span> option trades,{" "}
                <span className="text-muted-foreground">
                  {drafts.length - valid.length} rows with issues (skipped)
                </span>
                {optionDrafts.length > 0 && (
                  <label className="ml-4 inline-flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={importOptions}
                      onChange={(e) => setImportOptions(e.target.checked)}
                    />
                    import option rows as positions
                  </label>
                )}
              </div>

              <div className="max-h-64 overflow-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Ticker</TableHead>
                      <TableHead>Side</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead className="text-right">Price</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {drafts.slice(0, 50).map((d, i) => (
                      <TableRow key={i} className={d.issues ? "opacity-50" : ""}>
                        <TableCell className="font-mono text-xs">{d.date || "?"}</TableCell>
                        <TableCell className="font-mono">
                          {d.ticker}
                          {d.option && (
                            <Badge variant="outline" className="ml-1 text-[10px]">
                              {d.option.strike}
                              {d.option.type === "call" ? "C" : "P"} {d.option.expiry}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>{d.side}</TableCell>
                        <TableCell className="text-right font-mono">{d.quantity}</TableCell>
                        <TableCell className="text-right font-mono">{d.price}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {d.issues?.join(", ") ?? "ok"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {drafts.length > 50 && (
                  <p className="p-2 text-center text-xs text-muted-foreground">
                    …and {drafts.length - 50} more rows
                  </p>
                )}
              </div>

              <Button onClick={doImport} disabled={busy || valid.length === 0}>
                {busy
                  ? "Importing…"
                  : `Import ${stockDrafts.length + (importOptions ? optionDrafts.length : 0)} rows`}
              </Button>
              <p className="text-xs text-muted-foreground">
                Duplicates (same date, ticker, side, quantity, price) are skipped
                automatically, so re-importing the same file is safe.
              </p>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
