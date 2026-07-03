/**
 * Minimal single-password auth with an HMAC-signed expiry cookie.
 * Uses Web Crypto only, so it runs in both edge middleware and node routes.
 * If APP_PASSWORD is unset, auth is disabled (local dev convenience).
 */

export const SESSION_COOKIE = "invest_session"
const SESSION_DAYS = 30

function getSecret(): string {
  return process.env.AUTH_SECRET || process.env.APP_PASSWORD || "dev-secret"
}

export function authEnabled(): boolean {
  return Boolean(process.env.APP_PASSWORD)
}

async function hmac(payload: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(getSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  )
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload))
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

export async function createSessionToken(): Promise<string> {
  const exp = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000
  const payload = String(exp)
  return `${payload}.${await hmac(payload)}`
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!authEnabled()) return true
  if (!token) return false
  const [payload, sig] = token.split(".")
  if (!payload || !sig) return false
  const exp = Number(payload)
  if (!Number.isFinite(exp) || exp < Date.now()) return false
  const expected = await hmac(payload)
  if (sig.length !== expected.length) return false
  // constant-time compare
  let diff = 0
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i)
  return diff === 0
}

export function checkPassword(password: string): boolean {
  const expected = process.env.APP_PASSWORD ?? ""
  if (!expected) return true
  if (password.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < password.length; i++)
    diff |= password.charCodeAt(i) ^ expected.charCodeAt(i)
  return diff === 0
}

/** For API routes: check cron secret OR session cookie. */
export async function isAuthorizedRequest(req: Request): Promise<boolean> {
  const auth = req.headers.get("authorization")
  if (auth && process.env.CRON_SECRET && auth === `Bearer ${process.env.CRON_SECRET}`) {
    return true
  }
  const cookie = req.headers.get("cookie") ?? ""
  const match = cookie.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`))
  return verifySessionToken(match?.[1])
}
