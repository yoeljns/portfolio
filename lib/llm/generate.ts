import { generateObject } from "ai"
import { model } from "./client"
import { reportSchemas } from "./schemas"
import { buildPrompt } from "./prompts"
import { readJson, writeJson, paths } from "@/lib/blob"
import { buildSnapshot } from "@/lib/data/snapshot"
import { MODEL_ID, reportDate, type ReportKind } from "@/lib/config"
import type { MarketSnapshot, ReportEnvelope, ReportStatus } from "@/lib/types"

export async function getOrBuildSnapshot(
  date = reportDate(),
  force = false,
): Promise<MarketSnapshot> {
  if (!force) {
    const cached = await readJson<MarketSnapshot>(paths.snapshot(date))
    if (cached) return cached
  }
  const snap = await buildSnapshot(date)
  await writeJson(paths.snapshot(date), snap)
  return snap
}

export async function generateReport(
  kind: ReportKind,
  date = reportDate(),
  opts: { forceSnapshot?: boolean } = {},
): Promise<ReportEnvelope> {
  const snap = await getOrBuildSnapshot(date, opts.forceSnapshot)
  const { system, prompt } = buildPrompt(kind, snap)
  const schema = reportSchemas[kind]

  const { object } = await generateObject({
    model,
    schema,
    system,
    prompt,
    maxRetries: 2,
  })

  const envelope: ReportEnvelope = {
    kind,
    date,
    generatedAt: new Date().toISOString(),
    model: MODEL_ID,
    data: object,
    sourceHealth: snap.sources,
  }
  await writeJson(paths.report(date, kind), envelope)
  return envelope
}

export async function getReport<T = unknown>(
  kind: ReportKind,
  date: string,
): Promise<ReportEnvelope<T> | null> {
  return readJson<ReportEnvelope<T>>(paths.report(date, kind))
}

export async function getStatus(date: string): Promise<ReportStatus | null> {
  return readJson<ReportStatus>(paths.status(date))
}

export async function setStatus(status: ReportStatus): Promise<void> {
  status.updatedAt = new Date().toISOString()
  await writeJson(paths.status(status.date), status)
}
