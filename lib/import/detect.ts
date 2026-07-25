import { detectOptionSymbol, type DetectedOption } from "./occ"

/**
 * Broker CSV interpretation: header detection, column auto-mapping,
 * date/side normalization. Presets are best-effort; the UI always allows
 * manual column remapping, so unknown formats degrade to "generic".
 */

export type ColumnMapping = {
  date?: number
  ticker?: number
  side?: number
  quantity?: number
  price?: number
}

export type DraftTrade = {
  date: string
  ticker: string
  side: "buy" | "sell"
  quantity: number
  price: number
  note?: string
  option?: DetectedOption // set when the row's symbol is an option contract
  issues?: string[]
}

const HEADER_ALIASES: Record<keyof ColumnMapping, string[]> = {
  date: ["date", "trade date", "run date", "datetime", "time", "date/time", "settlement date"],
  ticker: ["symbol", "ticker", "instrument", "security", "stock", "asset"],
  side: ["side", "action", "type", "buy/sell", "transaction type", "activity type", "order type"],
  quantity: ["quantity", "qty", "shares", "units", "amount of shares", "no. of shares"],
  price: ["price", "fill price", "execution price", "avg price", "average price", "open rate", "price ($)", "trade price"],
}

export type BrokerPreset = "ibkr" | "schwab" | "fidelity" | "etoro" | "generic"

export function detectPreset(header: string[]): BrokerPreset {
  const h = header.map((c) => c.trim().toLowerCase())
  const has = (...names: string[]) => names.every((n) => h.some((c) => c.includes(n)))
  if (h[0] === "trades" || (has("symbol", "date/time") && has("t. price"))) return "ibkr"
  if (has("run date", "action", "symbol")) return "fidelity"
  if (has("date", "action", "symbol", "quantity") && h.some((c) => c.includes("fees & comm"))) return "schwab"
  if (has("action", "amount", "units") && h.some((c) => c.includes("open rate"))) return "etoro"
  return "generic"
}

/** Find the header row (some exports have preamble junk above it). */
export function findHeaderRow(rows: string[][]): number {
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const mapping = autoMapColumns(rows[i])
    const found = Object.values(mapping).filter((v) => v != null).length
    if (found >= 3) return i
  }
  return 0
}

export function autoMapColumns(header: string[]): ColumnMapping {
  const mapping: ColumnMapping = {}
  const lower = header.map((c) => c.trim().toLowerCase().replace(/^"|"$/g, ""))
  for (const key of Object.keys(HEADER_ALIASES) as (keyof ColumnMapping)[]) {
    // exact alias match wins, then substring match
    let idx = lower.findIndex((c) => HEADER_ALIASES[key].includes(c))
    if (idx < 0) {
      idx = lower.findIndex((c) => HEADER_ALIASES[key].some((a) => c.includes(a)))
    }
    if (idx >= 0) mapping[key] = idx
  }
  return mapping
}

function validDate(year: string, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

export function normalizeDate(raw: string): string | null {
  const s = raw.trim().replace(/"/g, "")
  if (!s) return null
  // ISO first: 2026-07-03 (possibly with time)
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return validDate(iso[1], Number(iso[2]), Number(iso[3]))
  // Slash: assume US MM/DD, but swap when that is impossible and DD/MM isn't
  // (e.g. 25/07/2026). Truly ambiguous in-range dates stay MM/DD.
  const us = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/)
  if (us) {
    const year = us[3].length === 2 ? `20${us[3]}` : us[3]
    let month = Number(us[1])
    let day = Number(us[2])
    if (month > 12 && day <= 12) [month, day] = [day, month]
    return validDate(year, month, day)
  }
  // EU: 03-07-2026 or 03.07.2026 (day first); swap if only month-first is valid
  const eu = s.match(/^(\d{1,2})[.-](\d{1,2})[.-](\d{4})/)
  if (eu) {
    let day = Number(eu[1])
    let month = Number(eu[2])
    if (month > 12 && day <= 12) [month, day] = [day, month]
    return validDate(eu[3], month, day)
  }
  const parsed = new Date(s)
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10)
  return null
}

export function normalizeSide(raw: string): "buy" | "sell" | null {
  const s = raw.trim().toLowerCase()
  if (/(^|\s)(buy|bot|bought|open buy|you bought|purchase)/.test(s)) return "buy"
  if (/(^|\s)(sell|sld|sold|open sell|you sold)/.test(s)) return "sell"
  // IBKR uses signed quantity instead of side; handled by caller
  return null
}

function parseNumber(raw: string): number | null {
  let s = raw.replace(/[$"]/g, "").trim()
  if (!s) return null
  // accounting negatives: (1,234.56)
  let sign = 1
  if (/^\(.*\)$/.test(s)) {
    sign = -1
    s = s.slice(1, -1).trim()
  }
  // European decimal comma ("102,30" / "1.234,56") vs US thousands commas
  if (/^-?[\d.]+,\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".")
  else s = s.replace(/,/g, "")
  const n = Number(s)
  return Number.isFinite(n) ? sign * n : null
}

export function rowsToDrafts(
  rows: string[][],
  headerIdx: number,
  mapping: ColumnMapping,
): DraftTrade[] {
  const drafts: DraftTrade[] = []
  for (const row of rows.slice(headerIdx + 1)) {
    if (row.every((c) => !c.trim())) continue
    const issues: string[] = []
    const rawTicker = mapping.ticker != null ? (row[mapping.ticker] ?? "").trim() : ""
    if (!rawTicker) continue

    const option = detectOptionSymbol(rawTicker) ?? undefined
    const ticker = option ? option.underlying : rawTicker.toUpperCase().replace(/\s+/g, "")
    if (!option && !/^[A-Z.^-]{1,8}$/.test(ticker)) continue // skip section/junk rows

    const date =
      mapping.date != null ? normalizeDate(row[mapping.date] ?? "") : null
    if (!date) issues.push("unrecognized date")

    let quantity =
      mapping.quantity != null ? parseNumber(row[mapping.quantity] ?? "") : null
    let side =
      mapping.side != null ? normalizeSide(row[mapping.side] ?? "") : null
    // IBKR-style signed quantity — ONLY when no side column is mapped at all.
    // A mapped side column with unrecognized text must flag the row, not
    // silently guess buy from a positive quantity.
    if (mapping.side == null && quantity != null && quantity !== 0) {
      side = quantity > 0 ? "buy" : "sell"
    }
    if (quantity != null) quantity = Math.abs(quantity)
    if (!side) issues.push("unrecognized side")
    if (!quantity) issues.push("missing quantity")

    const price = mapping.price != null ? parseNumber(row[mapping.price] ?? "") : null
    if (price == null) issues.push("missing price")

    drafts.push({
      date: date ?? "",
      ticker,
      side: side ?? "buy",
      quantity: quantity ?? 0,
      price: price ?? 0,
      option,
      issues: issues.length ? issues : undefined,
    })
  }
  return drafts
}
