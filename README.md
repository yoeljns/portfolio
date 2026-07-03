# Invest Intel — Personal AI Investment Intelligence Platform

A private, self-hosted recreation (and upgrade) of the AI investing platform shown in
[Bora Özkent's video](https://youtu.be/8AmSgIBl6uk): portfolio tracking plus six
AI-written daily reports built from live market data.

**This replaced the previous portfolio website** (still recoverable in git history).

## Modules

| Page | What it does |
| --- | --- |
| **Dashboard** | Portfolio value/P&L, today's report statuses, data-source health |
| **Portfolio** | Holdings with sub-portfolios, 15-min price refresh, FIFO trade log with realized/unrealized P&L, option positions |
| **Macro Report** | Top story, previous-day recap, event scenarios with probabilities, yield-curve/breakeven/Fed-balance-sheet indicators, economy health, alarm panel, portfolio impact |
| **Market Pulse** | Sector rotation map, breadth (11 sectors, RSP vs SPY), MA status, VIX term structure, Fear & Greed, catalyst calendar |
| **Option Pulse** | Dealer gamma (GEX) computed from CBOE SPX chain, gamma regime + flip point, scenario tree with S&P bands, daily options lesson |
| **Technicals & Setups** | Per-holding technical alerts (52w-high, 200-day, broken trends), earnings watch, top setups with entry/target/stop anchored to computed levels |
| **Port News** | Per-holding headlines (Yahoo RSS) with AI sentiment summary |
| **Protect** | Risk gauge (concentration, theme correlation, event risk) + 3 hedge plans with cost and −5%/−10% protection estimates |

Every report has a glossary and an **"Explain simpler"** button (Claude rewrites any
section in plain language). All numbers in reports come from computed data injected
into the prompt — the model is instructed never to invent values, and unavailable
sources are flagged rather than guessed.

## Data sources (all free)

- **Yahoo Finance v8 chart API** — quotes, 1y history, VIX complex, fed funds futures (Stooq CSV fallback)
- **CBOE delayed quotes** — SPX options chain with precomputed greeks + OI (GEX)
- **FRED** — treasury spreads, breakevens, Fed balance sheet, Sahm rule, HY OAS, housing/autos/credit
- **CNN Fear & Greed**, **Yahoo per-ticker RSS**
- Rate-cut odds are approximated from ZQ futures (CME FedWatch has no free API); AAII/NAAIM have no free feed and are omitted gracefully

## Setup

1. **Vercel project** (this repo). Connect a **Vercel Blob** store (used as the JSON datastore).
2. **Environment variables** (Vercel → Settings → Environment Variables):
   - `ANTHROPIC_API_KEY` — Claude API key
   - `FRED_API_KEY` — free at https://fred.stlouisfed.org/docs/api/api_key.html
   - `APP_PASSWORD` — your login password (auth is disabled while unset)
   - `AUTH_SECRET` — any long random string (session cookie signing)
   - `CRON_SECRET` — any long random string (Vercel sends it with cron calls)
   - `MODEL_ID` — optional, defaults to `claude-sonnet-5`
   - `BLOB_READ_WRITE_TOKEN` — auto-added when the Blob store is connected
3. **Deploy.** The cron in `vercel.json` generates all reports daily at 08:30 UTC
   (~4:30 AM ET), matching the video's schedule.
4. **Seed sample data** (optional): `vercel env pull .env.local && pnpm seed`,
   then replace with your real trades in the Portfolio UI.
5. Generate your first reports with the **"Generate today's reports"** button on the
   dashboard.

## Local development

```bash
pnpm install
vercel env pull .env.local   # or create it manually
pnpm dev
```

Useful checks:
- `curl localhost:3000/api/debug/snapshot` — data-layer health (dev only)
- `curl -X POST localhost:3000/api/cron/daily-report -H "Authorization: Bearer $CRON_SECRET"` — full generation run; re-running skips completed steps (resumable checkpointing in `status.json`)

## Architecture notes

- **No database** — Vercel Blob holds JSON documents (`data/holdings.json`,
  `data/trades.json`, `reports/YYYY-MM-DD/*.json`). Blob URLs are public-but-unguessable;
  all app access is password-gated. Don't share blob URLs.
- **Cron orchestration** — `snapshot → macro → pulse → options → technicals → news → protect`,
  checkpointed per step; if the function nears its time limit it self-chains another
  invocation and resumes where it left off.
- **Indicators are code, narratives are AI** — SMAs, RSI, GEX, VIX structure, breadth,
  FIFO P&L, concentration/correlation risk are all computed deterministically; Claude
  only interprets them.
- Option P&L for open personal positions is marked at intrinsic value (no free live
  quotes for arbitrary option positions).

**Not financial advice.** This is a personal analysis and education tool.
