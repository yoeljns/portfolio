import { NextResponse } from "next/server"
import { checkPassword, createSessionToken, SESSION_COOKIE } from "@/lib/auth"

export async function POST(req: Request) {
  const { password } = await req.json().catch(() => ({ password: "" }))
  if (!checkPassword(String(password ?? ""))) {
    return NextResponse.json({ error: "Invalid password" }, { status: 401 })
  }
  const token = await createSessionToken()
  const res = NextResponse.json({ ok: true })
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 30 * 24 * 60 * 60,
    path: "/",
  })
  return res
}
