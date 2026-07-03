/**
 * Seed sample portfolio data into Vercel Blob.
 * Usage: pnpm seed   (requires BLOB_READ_WRITE_TOKEN in .env.local)
 * Replace the sample positions with your real ones in the UI afterwards.
 */
async function main() {
  const { writeJson, paths } = await import("../lib/blob")

  const holdings = {
    subPortfolios: [
      { id: "core", name: "Core", description: "Long-term compounders" },
      { id: "ai", name: "AI & Semis", description: "AI infrastructure theme" },
      { id: "spec", name: "Speculative", description: "Higher-risk swing ideas" },
    ],
    tickerMeta: {
      NVDA: { name: "NVIDIA", theme: "AI & Semis" },
      MSFT: { name: "Microsoft", theme: "AI Software" },
      AMD: { name: "AMD", theme: "AI & Semis" },
      SMH: { name: "VanEck Semiconductor ETF", theme: "AI & Semis" },
      GOOGL: { name: "Alphabet", theme: "AI Software" },
      RKLB: { name: "Rocket Lab", theme: "Space" },
    },
    options: [
      {
        id: crypto.randomUUID(),
        underlying: "NVDA",
        type: "put",
        side: "long",
        strike: 150,
        expiry: "2026-09-18",
        contracts: 2,
        premium: 6.5,
        openDate: "2026-06-15",
        status: "open",
        note: "Portfolio hedge",
      },
    ],
  }

  const mkTrade = (
    ticker: string,
    subPortfolioId: string,
    side: "buy" | "sell",
    quantity: number,
    price: number,
    date: string,
  ) => ({ id: crypto.randomUUID(), ticker, subPortfolioId, side, quantity, price, date })

  const trades = [
    mkTrade("NVDA", "ai", "buy", 40, 118.5, "2025-04-10"),
    mkTrade("NVDA", "ai", "buy", 20, 141.2, "2025-09-02"),
    mkTrade("NVDA", "ai", "sell", 15, 172.4, "2026-01-20"),
    mkTrade("AMD", "ai", "buy", 60, 102.3, "2025-05-14"),
    mkTrade("SMH", "ai", "buy", 25, 238.9, "2025-06-30"),
    mkTrade("MSFT", "core", "buy", 30, 415.6, "2025-03-21"),
    mkTrade("GOOGL", "core", "buy", 50, 168.2, "2025-07-08"),
    mkTrade("RKLB", "spec", "buy", 200, 24.8, "2025-11-05"),
  ]

  await writeJson(paths.holdings, holdings)
  await writeJson(paths.trades, trades)
  console.log("Seeded sample holdings + trades to Blob.")
  console.log("Sub-portfolios: Core, AI & Semis, Speculative")
  console.log("Tickers:", [...new Set(trades.map((t) => t.ticker))].join(", "))
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
