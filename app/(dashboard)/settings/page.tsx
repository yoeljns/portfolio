"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { RegenerateAllButton } from "@/components/regenerate-all-button"
import { toast } from "sonner"

export default function SettingsPage() {
  const [holdingsJson, setHoldingsJson] = useState("")
  const [busy, setBusy] = useState(false)
  const [emailDigest, setEmailDigest] = useState(true)
  const [emailConfigured, setEmailConfigured] = useState<boolean | null>(null)
  const [emailTo, setEmailTo] = useState<string | null>(null)

  useEffect(() => {
    fetch("/api/portfolio/holdings")
      .then((r) => r.json())
      .then((j) => setHoldingsJson(JSON.stringify(j, null, 2)))
      .catch(() => toast.error("Failed to load holdings"))
    fetch("/api/settings")
      .then((r) => r.json())
      .then((j) => {
        setEmailDigest(j.settings?.emailDigest !== false)
        setEmailConfigured(Boolean(j.email?.configured))
        setEmailTo(j.email?.to ?? null)
      })
      .catch(() => {})
  }, [])

  async function toggleDigest(on: boolean) {
    setEmailDigest(on)
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emailDigest: on }),
    })
    if (res.ok) toast.success(on ? "Morning digest on" : "Morning digest off")
    else toast.error("Failed to save setting")
  }

  async function saveHoldings() {
    let parsed: unknown
    try {
      parsed = JSON.parse(holdingsJson)
    } catch {
      toast.error("Invalid JSON")
      return
    }
    setBusy(true)
    const res = await fetch("/api/portfolio/holdings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed),
    })
    setBusy(false)
    if (res.ok) toast.success("Holdings saved")
    else {
      const j = await res.json().catch(() => ({}))
      toast.error(j.error ?? "Save failed")
    }
  }

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Report Generation</CardTitle>
          <CardDescription>
            Reports auto-generate daily via cron (~4:30 AM ET). You can also force a full
            regeneration with fresh market data.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <RegenerateAllButton force />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Morning Email Digest</CardTitle>
          <CardDescription>
            Daily email with alerts and report headlines after each cron run.
            {emailConfigured === false &&
              " Requires RESEND_API_KEY and ALERT_EMAIL env vars (free at resend.com)."}
            {emailConfigured && emailTo && ` Sending to ${emailTo}.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex items-center gap-3">
          <Switch checked={emailDigest} onCheckedChange={toggleDigest} />
          <span className="text-sm">{emailDigest ? "Enabled" : "Disabled"}</span>
          {emailConfigured === false && (
            <span className="text-xs text-muted-foreground">(inactive until env vars are set)</span>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Portfolio Configuration (JSON)</CardTitle>
          <CardDescription>
            Sub-portfolios and ticker themes (used by risk analysis). Trades, options,
            and the watchlist are managed on the Portfolio page.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            value={holdingsJson}
            onChange={(e) => setHoldingsJson(e.target.value)}
            className="min-h-80 font-mono text-xs"
            spellCheck={false}
          />
          <Button onClick={saveHoldings} disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Required Environment Variables</CardTitle>
          <CardDescription>Set these in your Vercel project settings.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li><code>ANTHROPIC_API_KEY</code> — Claude API key (report generation)</li>
            <li><code>FRED_API_KEY</code> — free key from fred.stlouisfed.org (macro data)</li>
            <li><code>BLOB_READ_WRITE_TOKEN</code> — Vercel Blob (auto-set when Blob store is connected)</li>
            <li><code>APP_PASSWORD</code> — login password (auth is disabled if unset)</li>
            <li><code>AUTH_SECRET</code> — random string for session signing</li>
            <li><code>CRON_SECRET</code> — random string; Vercel sends it with cron invocations</li>
            <li><code>MODEL_ID</code> — optional, defaults to <code>claude-sonnet-5</code></li>
            <li><code>RESEND_API_KEY</code> + <code>ALERT_EMAIL</code> — optional, morning email digest</li>
            <li><code>APP_URL</code> — optional, absolute URL used in digest links</li>
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}
