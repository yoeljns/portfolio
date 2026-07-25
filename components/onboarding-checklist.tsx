"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { CheckCircle2, Circle, Rocket } from "lucide-react"

type Step = { key: string; ok: boolean; label: string; help: string; optional?: boolean }

/** Shown on the dashboard until every required setup step is green. */
export function OnboardingChecklist() {
  const [steps, setSteps] = useState<Step[] | null>(null)

  useEffect(() => {
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setSteps(j?.steps ?? null))
      .catch(() => {})
  }, [])

  if (!steps) return null
  const required = steps.filter((s) => !s.optional)
  if (required.every((s) => s.ok)) return null // fully set up — hide

  return (
    <Card className="border-primary/30">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Rocket className="h-4 w-4 text-primary" />
          Finish setting up ({required.filter((s) => s.ok).length}/{required.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {steps.map((s) => (
          <div key={s.key} className="flex items-start gap-2 text-sm">
            {s.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            ) : (
              <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            )}
            <div>
              <span className={s.ok ? "text-muted-foreground line-through" : "font-medium"}>
                {s.label}
                {s.optional && " (optional)"}
              </span>
              {!s.ok && <p className="text-xs text-muted-foreground">{s.help}</p>}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
