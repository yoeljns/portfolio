import { parseOptionSymbol } from "@/lib/data/cboe"

/**
 * Detect option contracts in broker CSV symbol/description cells.
 * Supports OCC compact ("NVDA260918P00150000", with or without spaces)
 * and Schwab/Fidelity-style verbose ("NVDA 09/18/2026 150.00 P").
 */

export type DetectedOption = {
  underlying: string
  type: "call" | "put"
  strike: number
  expiry: string // YYYY-MM-DD
}

export function detectOptionSymbol(raw: string): DetectedOption | null {
  const cleaned = raw.trim().toUpperCase()

  // OCC compact, possibly space-padded like "NVDA  260918P00150000"
  const compact = cleaned.replace(/\s+/g, "")
  const occ = parseOptionSymbol(compact)
  if (occ) {
    return {
      underlying: occ.root,
      type: occ.type,
      strike: occ.strike,
      expiry: occ.expiry,
    }
  }

  // Verbose: "NVDA 09/18/2026 150.00 P" or "NVDA 09/18/2026 150 PUT"
  const verbose = cleaned.match(
    /^([A-Z.]{1,6})\s+(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s+\$?(\d+(?:\.\d+)?)\s+(C|P|CALL|PUT)$/,
  )
  if (verbose) {
    const [, underlying, mm, dd, yy, strike, cp] = verbose
    const year = yy.length === 2 ? `20${yy}` : yy
    return {
      underlying,
      type: cp.startsWith("C") ? "call" : "put",
      strike: Number(strike),
      expiry: `${year}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`,
    }
  }
  return null
}
