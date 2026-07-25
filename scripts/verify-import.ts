/** CSV import verification with broker-format fixtures. Run: pnpm tsx scripts/verify-import.ts */
import { parseCsv } from "../lib/import/csv"
import {
  autoMapColumns,
  detectPreset,
  findHeaderRow,
  normalizeDate,
  normalizeSide,
  rowsToDrafts,
} from "../lib/import/detect"
import { detectOptionSymbol } from "../lib/import/occ"

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(`ASSERT: ${msg}`)
}

// 1. RFC-4180: quoted commas + escaped quotes
const tricky = parseCsv('a,"b,c","say ""hi"""\n1,2,3\r\n4,5,6')
assert(tricky.length === 3, "3 rows")
assert(tricky[0][1] === "b,c", "quoted comma")
assert(tricky[0][2] === 'say "hi"', "escaped quote")

// 2. Generic format
const generic = `Date,Ticker,Side,Quantity,Price
2026-05-01,NVDA,buy,10,120.50
2026-05-02,MSFT,sell,5,415.20`
{
  const rows = parseCsv(generic)
  const h = findHeaderRow(rows)
  const m = autoMapColumns(rows[h])
  const drafts = rowsToDrafts(rows, h, m)
  assert(drafts.length === 2 && !drafts[0].issues, "generic parses clean")
  assert(drafts[0].ticker === "NVDA" && drafts[0].side === "buy", "generic fields")
}

// 3. Schwab-style (Action text, $ prices, MM/DD/YYYY)
const schwab = `Date,Action,Symbol,Description,Quantity,Price,Fees & Comm,Amount
07/01/2026,Buy,AMD,ADVANCED MICRO DEVICES,25,"$102.30","$0.65","-$2,558.15"
06/15/2026,Sell,NVDA,NVIDIA CORP,10,"$172.40","$0.65","$1,723.35"`
{
  const rows = parseCsv(schwab)
  const h = findHeaderRow(rows)
  assert(detectPreset(rows[h]) === "schwab", "schwab preset detected")
  const drafts = rowsToDrafts(rows, h, autoMapColumns(rows[h]))
  assert(drafts.length === 2 && !drafts[0].issues, "schwab parses clean")
  assert(drafts[0].date === "2026-07-01", "US date normalized")
  assert(drafts[0].price === 102.3, "dollar price parsed")
  assert(drafts[1].side === "sell", "sell action")
}

// 4. Fidelity-style
const fidelity = `Run Date,Action,Symbol,Description,Type,Quantity,Price ($),Commission ($),Fees ($),Accrued Interest ($),Amount ($),Settlement Date
 06/20/2026, YOU BOUGHT,GOOGL,ALPHABET INC,Cash,50,168.20,0,0.03,0,-8410.03, 06/22/2026`
{
  const rows = parseCsv(fidelity)
  const h = findHeaderRow(rows)
  assert(detectPreset(rows[h]) === "fidelity", "fidelity preset detected")
  const drafts = rowsToDrafts(rows, h, autoMapColumns(rows[h]))
  assert(drafts.length === 1 && !drafts[0].issues, `fidelity clean, got ${JSON.stringify(drafts)}`)
  assert(drafts[0].side === "buy", "YOU BOUGHT → buy")
}

// 5. IBKR-style signed quantity, no side column
const ibkr = `Symbol,Date/Time,Quantity,T. Price,Proceeds
NVDA,"2026-06-10, 10:31:22",40,118.50,-4740
AMD,"2026-06-11, 11:02:10",-15,110.25,1653.75`
{
  const rows = parseCsv(ibkr)
  const h = findHeaderRow(rows)
  const drafts = rowsToDrafts(rows, h, autoMapColumns(rows[h]))
  assert(drafts.length === 2 && !drafts[0].issues, "ibkr parses")
  assert(drafts[0].side === "buy" && drafts[0].quantity === 40, "positive qty → buy")
  assert(drafts[1].side === "sell" && drafts[1].quantity === 15, "negative qty → sell, abs")
}

// 6. Option rows: OCC compact + Schwab verbose
assert(
  JSON.stringify(detectOptionSymbol("NVDA260918P00150000")) ===
    JSON.stringify({ underlying: "NVDA", type: "put", strike: 150, expiry: "2026-09-18" }),
  "OCC compact",
)
assert(
  JSON.stringify(detectOptionSymbol("NVDA 09/18/2026 150.00 P")) ===
    JSON.stringify({ underlying: "NVDA", type: "put", strike: 150, expiry: "2026-09-18" }),
  "verbose option symbol",
)
assert(detectOptionSymbol("NVDA") === null, "plain ticker is not an option")

const withOptions = `Date,Action,Symbol,Quantity,Price
07/01/2026,Buy to Open,NVDA 09/18/2026 150.00 P,2,6.50
07/01/2026,Buy,NVDA,10,205.00`
{
  const rows = parseCsv(withOptions)
  const h = findHeaderRow(rows)
  const drafts = rowsToDrafts(rows, h, autoMapColumns(rows[h]))
  assert(drafts.length === 2, "two rows")
  assert(drafts[0].option?.strike === 150 && drafts[0].ticker === "NVDA", "option row detected")
  assert(!drafts[1].option, "stock row not flagged as option")
}

// 7. Date normalization variants
assert(normalizeDate("2026-07-03 15:30") === "2026-07-03", "iso+time")
assert(normalizeDate("7/3/2026") === "2026-07-03", "us short")
assert(normalizeDate("03.07.2026") === "2026-07-03", "eu dots")
assert(normalizeDate("25/07/2026") === "2026-07-25", "DD/MM auto-swapped when MM/DD impossible")
assert(normalizeDate("13/32/2026") === null, "impossible date rejected, not guessed")
assert(normalizeDate("2026-13-01") === null, "invalid ISO month rejected")
assert(normalizeSide("Open Buy") === "buy", "etoro open buy")

// 7b. Number normalization: accounting negatives + European decimal commas
const euro = `Date,Ticker,Side,Quantity,Price
2026-05-01,SAP,buy,10,"102,30"
2026-05-02,NVDA,sell,5,"(1,234.56)"`
{
  const rows = parseCsv(euro)
  const h = findHeaderRow(rows)
  const drafts = rowsToDrafts(rows, h, autoMapColumns(rows[h]))
  assert(drafts[0].price === 102.3, `euro decimal comma -> 102.30, got ${drafts[0].price}`)
  assert(drafts[1].price === -1234.56, `accounting parens -> negative, got ${drafts[1].price}`)
}

// 7c. Mapped side column with unrecognized text must FLAG, not guess buy
const badSide = `Date,Ticker,Side,Quantity,Price
2026-05-01,NVDA,Transfer In,10,120.50`
{
  const rows = parseCsv(badSide)
  const h = findHeaderRow(rows)
  const drafts = rowsToDrafts(rows, h, autoMapColumns(rows[h]))
  assert(drafts[0].issues?.includes("unrecognized side"), "unknown side text flagged")
}

// 8. Preamble junk above header
const junk = `Account Statement
Generated 2026-07-03

Date,Ticker,Side,Quantity,Price
2026-05-01,NVDA,buy,10,120.50`
{
  const rows = parseCsv(junk)
  const h = findHeaderRow(rows)
  assert(rows[h][0] === "Date" && rows[h][1] === "Ticker", `header row found, got ${rows[h]}`)
  const drafts = rowsToDrafts(rows, h, autoMapColumns(rows[h]))
  assert(drafts.length === 1 && !drafts[0].issues, "junk preamble skipped")
}

console.log("CSV IMPORT: ALL CHECKS PASSED")
