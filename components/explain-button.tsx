"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Sparkles, Loader2 } from "lucide-react"

/** "Explain simpler" — rewrites any report section in plain language via Claude. */
export function ExplainButton({ text, context }: { text: string; context?: string }) {
  const [explanation, setExplanation] = useState<string>("")
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)

  async function explain() {
    if (explanation || loading) return
    setLoading(true)
    try {
      const res = await fetch("/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, context }),
      })
      const json = await res.json()
      setExplanation(json.explanation ?? json.error ?? "Failed to explain.")
    } catch {
      setExplanation("Failed to explain — try again.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (o) explain()
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs text-muted-foreground">
          <Sparkles className="h-3 w-3" />
          Explain simpler
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-96 text-sm" align="end">
        {loading ? (
          <div className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Simplifying…
          </div>
        ) : (
          <p className="whitespace-pre-wrap leading-relaxed">{explanation}</p>
        )}
      </PopoverContent>
    </Popover>
  )
}
