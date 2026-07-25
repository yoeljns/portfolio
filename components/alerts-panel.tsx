import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { readJson, paths } from "@/lib/blob"
import type { AlertsDoc } from "@/lib/alerts"
import { BellRing } from "lucide-react"

const severityColor: Record<string, string> = {
  critical: "bg-red-500/15 text-red-500",
  warning: "bg-yellow-500/15 text-yellow-600",
  info: "bg-sky-500/15 text-sky-500",
}

/** Server component: latest alert run, shown on the dashboard. */
export async function AlertsPanel() {
  const doc = await readJson<AlertsDoc>(paths.alertsLatest)
  if (!doc) return null

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <BellRing className="h-4 w-4" />
          Alerts ({doc.date})
          {doc.emailSentAt && (
            <span className="text-xs font-normal text-muted-foreground">
              · emailed {new Date(doc.emailSentAt).toLocaleTimeString()}
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {doc.alerts.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No alerts — nothing tripped the rules (VIX spike, gamma flip, 200-day breaks,
            stop-loss hits, earnings, drawdown, sentiment extremes, watchlist targets).
          </p>
        ) : (
          <div className="space-y-2">
            {doc.alerts.map((a) => (
              <div key={a.id} className="flex items-start gap-2">
                <Badge className={`${severityColor[a.severity]} border-0 uppercase`}>
                  {a.severity}
                </Badge>
                <div>
                  <span className="text-sm font-medium">{a.title}</span>
                  <p className="text-xs text-muted-foreground">{a.detail}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
