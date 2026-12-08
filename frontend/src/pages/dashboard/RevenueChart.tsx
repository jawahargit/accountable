import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import type { MonthFigure } from "../../api/types";
import { money, monthLong, monthShort, shortMoney } from "../../lib/format";

export function RevenueTooltip({ active, payload }: { active?: boolean; payload?: { payload: MonthFigure }[] }) {
  if (!active || !payload?.length) return null;
  const m = payload[0].payload;
  return (
    <div className="chart-tip">
      <span>{monthLong(m.month)}</span>
      <b>{money(m.revenue_cents)}</b>
    </div>
  );
}

export function RevenueChart({ months }: { months: MonthFigure[] }) {
  return (
    <div style={{ height: 270, marginTop: 10 }} role="img" aria-label="Revenue won by month, last 12 months">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={months} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#06D6A0" stopOpacity={0.28} />
              <stop offset="1" stopColor="#06D6A0" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#EDF1F2" vertical={false} />
          <XAxis
            dataKey="month"
            tickFormatter={monthShort}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "#52707C", fontSize: 11, fontFamily: "Instrument Sans" }}
            dy={6}
          />
          <YAxis
            tickFormatter={(v: number) => (v === 0 ? "$0" : shortMoney(v))}
            tickLine={false}
            axisLine={false}
            width={56}
            tick={{ fill: "#52707C", fontSize: 11, fontFamily: "JetBrains Mono" }}
          />
          <Tooltip content={<RevenueTooltip />} cursor={{ stroke: "#CDD8DB" }} />
          <Area
            type="linear"
            dataKey="revenue_cents"
            stroke="#073B4C"
            strokeWidth={2.5}
            fill="url(#revenueFill)"
            dot={{ r: 3, fill: "#fff", stroke: "#073B4C", strokeWidth: 2 }}
            activeDot={{ r: 5, fill: "#073B4C", stroke: "#073B4C" }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
