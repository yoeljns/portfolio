"use client"

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

export function PerformanceChart({
  series,
}: {
  series: { date: string; portfolio: number; spy?: number; qqq?: number }[]
}) {
  if (series.length < 2) return null
  return (
    <ResponsiveContainer width="100%" height={340}>
      <LineChart data={series} margin={{ top: 5, right: 10, bottom: 5, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
        <XAxis dataKey="date" tick={{ fontSize: 10 }} minTickGap={40} />
        <YAxis
          tick={{ fontSize: 11 }}
          domain={["auto", "auto"]}
          label={{ value: "Indexed (start = 100)", angle: -90, position: "insideLeft", fontSize: 11 }}
        />
        <Tooltip
          formatter={(v: number, name: string) => [v?.toFixed(1), name]}
          contentStyle={{ background: "hsl(var(--background))", borderColor: "hsl(var(--border))" }}
        />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <ReferenceLine y={100} stroke="currentColor" opacity={0.3} />
        <Line type="monotone" dataKey="portfolio" name="Portfolio" stroke="#38bdf8" strokeWidth={2} dot={false} />
        <Line type="monotone" dataKey="spy" name="SPY" stroke="#a3a3a3" strokeWidth={1.5} dot={false} />
        <Line type="monotone" dataKey="qqq" name="QQQ" stroke="#8b5cf6" strokeWidth={1.5} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  )
}
