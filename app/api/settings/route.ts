import { NextResponse } from "next/server"
import { readJson, writeJson, paths } from "@/lib/blob"
import { appSettingsSchema } from "@/lib/types"

export const dynamic = "force-dynamic"

export async function GET() {
  const settings = (await readJson(paths.settings)) ?? {}
  return NextResponse.json({
    settings,
    email: {
      configured: Boolean(process.env.RESEND_API_KEY && process.env.ALERT_EMAIL),
      to: process.env.ALERT_EMAIL
        ? process.env.ALERT_EMAIL.replace(/(.).+(@.+)/, "$1***$2")
        : null,
    },
  })
}

export async function PUT(req: Request) {
  const body = await req.json().catch(() => null)
  const parsed = appSettingsSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid settings" }, { status: 400 })
  }
  await writeJson(paths.settings, parsed.data)
  return NextResponse.json({ ok: true })
}
