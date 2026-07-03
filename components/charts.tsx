"use client"

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

const POS = "hsl(142 71% 45%)"
const NEG = "hsl(0 72% 51%)"

export function SectorRotationChart({
  data,
}: {
  data: { sector: string; ticker: string; relRet5d?: number }[]
}) {
  const rows = data
    .filter((d) => d.relRet5d != null)
    .map((d) => ({ name: d.ticker, sector: d.sector, value: d.relRet5d! }))
    .sort((a, b) => b.value - a.value)
  if (!rows.length) return null
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={rows} margin={{ top: 5, right: 5, bottom: 5, left: 5 }}>
        <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
        <YAxis
          tick={{ fontSize: 11 }}
          label={{ value: "5d vs SPY (%)", angle: -90, position: "insideLeft", fontSize: 11 }}
        />
        <Tooltip
          formatter={(v: number) => [`${v.toFixed(2)}%`, "5d rel. return"]}
          labelFormatter={(l, p) => (p?.[0]?.payload as any)?.sector ?? l}
          contentStyle={{ background: "hsl(var(--background))", borderColor: "hsl(var(--border))" }}
        />
        <ReferenceLine y={0} stroke="currentColor" opacity={0.4} />
        <Bar dataKey="value" radius={[3, 3, 0, 0]}>
          {rows.map((r, i) => (
            <Cell key={i} fill={r.value >= 0 ? POS : NEG} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export function GexChart({
  data,
  spot,
  flipPoint,
}: {
  data: { strike: number; gexBn: number }[]
  spot: number
  flipPoint?: number
}) {
  // Focus on ±10% around spot and aggregate to reduce noise
  const rows = data
    .filter((d) => d.strike > spot * 0.9 && d.strike < spot * 1.1 && d.gexBn !== 0)
    .map((d) => ({ strike: d.strike, gexBn: d.gexBn }))
  if (!rows.length) return null
  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={rows} margin={{ top: 5, right: 5, bottom: 5, left: 5 }}>
        <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
        <XAxis
          dataKey="strike"
          tick={{ fontSize: 10 }}
          type="number"
          domain={["dataMin", "dataMax"]}
          tickCount={8}
        />
        <YAxis
          tick={{ fontSize: 11 }}
          label={{ value: "GEX ($bn/1%)", angle: -90, position: "insideLeft", fontSize: 11 }}
        />
        <Tooltip
          formatter={(v: number) => [`$${v.toFixed(2)}bn`, "Dealer gamma"]}
          labelFormatter={(l) => `Strike ${l}`}
          contentStyle={{ background: "hsl(var(--background))", borderColor: "hsl(var(--border))" }}
        />
        <ReferenceLine y={0} stroke="currentColor" opacity={0.4} />
        <ReferenceLine
          x={spot}
          stroke="#eab308"
          strokeDasharray="4 4"
          label={{ value: "Spot", fontSize: 10, fill: "#eab308" }}
        />
        {flipPoint != null && (
          <ReferenceLine
            x={flipPoint}
            stroke="#38bdf8"
            strokeDasharray="4 4"
            label={{ value: "Flip", fontSize: 10, fill: "#38bdf8" }}
          />
        )}
        <Bar dataKey="gexBn">
          {rows.map((r, i) => (
            <Cell key={i} fill={r.gexBn >= 0 ? POS : NEG} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export function VixTermChart({
  vix9d,
  vix,
  vix3m,
}: {
  vix9d?: number
  vix?: number
  vix3m?: number
}) {
  const rows = [
    { name: "9-day", value: vix9d },
    { name: "Spot (30d)", value: vix },
    { name: "3-month", value: vix3m },
  ].filter((r) => r.value != null) as { name: string; value: number }[]
  if (rows.length < 2) return null
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={rows} margin={{ top: 5, right: 5, bottom: 5, left: 5 }}>
        <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
        <YAxis tick={{ fontSize: 11 }} domain={[0, "auto"]} />
        <Tooltip
          formatter={(v: number) => [v.toFixed(2), "Level"]}
          contentStyle={{ background: "hsl(var(--background))", borderColor: "hsl(var(--border))" }}
        />
        <Bar dataKey="value" fill="#8b5cf6" radius={[3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function RiskGauge({ score, level }: { score: number; level: string }) {
  const angle = -90 + (Math.min(Math.max(score, 0), 100) / 100) * 180
  const color = score < 35 ? POS : score < 65 ? "#eab308" : NEG
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 200 110" className="w-56">
        <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="currentColor" opacity={0.15} strokeWidth={14} strokeLinecap="round" />
        <path
          d="M 20 100 A 80 80 0 0 1 180 100"
          fill="none"
          stroke={color}
          strokeWidth={14}
          strokeLinecap="round"
          strokeDasharray={`${(score / 100) * 251} 251`}
        />
        <line
          x1={100}
          y1={100}
          x2={100 + 62 * Math.cos((angle * Math.PI) / 180)}
          y2={100 + 62 * Math.sin((angle * Math.PI) / 180)}
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
        />
        <circle cx={100} cy={100} r={5} fill="currentColor" />
        <text x={100} y={70} textAnchor="middle" fontSize={24} fontWeight={600} fill="currentColor">
          {Math.round(score)}
        </text>
      </svg>
      <span className="text-sm font-medium uppercase tracking-wide" style={{ color }}>
        {level}
      </span>
    </div>
  )
}
