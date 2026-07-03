"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { Loader2, PlayCircle } from "lucide-react"

export function RegenerateAllButton({ force }: { force?: boolean }) {
  const [busy, setBusy] = useState(false)
  const router = useRouter()

  async function run() {
    setBusy(true)
    toast.info("Generating all reports — this takes a few minutes…")
    try {
      const res = await fetch(`/api/cron/daily-report${force ? "?force=1" : ""}`, {
        method: "POST",
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? "failed")
      const errors = Object.entries(json.steps ?? {}).filter(([, v]) =>
        String(v).startsWith("error"),
      )
      if (json.chained) {
        toast.info("Time limit reached — generation continues in the background.")
      } else if (errors.length) {
        toast.warning(`Done with ${errors.length} failed step(s): ${errors.map(([k]) => k).join(", ")}`)
      } else {
        toast.success("All reports generated")
      }
      router.refresh()
    } catch (e) {
      toast.error(`Generation failed: ${e instanceof Error ? e.message : e}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button onClick={run} disabled={busy}>
      {busy ? (
        <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
      ) : (
        <PlayCircle className="mr-1.5 h-4 w-4" />
      )}
      {force ? "Regenerate all (fresh data)" : "Generate today's reports"}
    </Button>
  )
}
