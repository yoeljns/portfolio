import { NextRequest, NextResponse } from "next/server"
import { SESSION_COOKIE, verifySessionToken, authEnabled } from "@/lib/auth"

export async function middleware(req: NextRequest) {
  if (!authEnabled()) return NextResponse.next()

  const token = req.cookies.get(SESSION_COOKIE)?.value
  if (await verifySessionToken(token)) return NextResponse.next()

  if (req.nextUrl.pathname.startsWith("/api")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const url = req.nextUrl.clone()
  url.pathname = "/login"
  url.search = ""
  return NextResponse.redirect(url)
}

export const config = {
  matcher: [
    /*
     * Protect everything except:
     * - /login and /api/auth/login (entry point)
     * - /api/cron (authenticated via CRON_SECRET inside the route)
     * - /api/debug (dev-only, gated inside the route)
     * - Next.js internals and static assets
     */
    "/((?!login|api/auth/login|api/cron|api/debug|manifest.webmanifest|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|ico|webp)).*)",
  ],
}
