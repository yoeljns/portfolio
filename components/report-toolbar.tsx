"use client"

import { useState } from "react"
import { useRouter, usePathname } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { RefreshCw, Loader2 } from "lucide-react"
import { toast } from "sonner"
import type { ReportKind } from "@/lib/config"

export function ReportToolbar({
  kind,
  date,
  dates,
}: {
  kind: ReportKind
  date: string | null
  dates: string[]
}) {
  const router = useRouter()
  const pathname = usePathname()
  const [busy, setBusy] = useState(false)

  async function regenerate() {
    setBusy(true)
    toast.info("Regenerating report — this takes ~1 minute…")
    try {
      const res = await fetch("/api/reports/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ report: kind, forceSnapshot: true }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? "failed")
      toast.success("Report regenerated")
      router.refresh()
    } catch (e) {
      toast.error(`Regeneration failed: ${e instanceof Error ? e.message : e}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex items-center gap-2">
      {dates.length > 0 && (
        <Select
          value={date ?? undefined}
          onValueChange={(d) => router.push(`${pathname}?date=${d}`)}
        >
          <SelectTrigger className="h-9 w-[150px]">
            <SelectValue placeholder="Date" />
          </SelectTrigger>
          <SelectContent>
            {dates.map((d) => (
              <SelectItem key={d} value={d}>
                {d}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <Button variant="outline" size="sm" onClick={regenerate} disabled={busy}>
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <RefreshCw className="h-4 w-4" />
        )}
        <span className="ml-1.5">Regenerate</span>
      </Button>
    </div>
  )
}
