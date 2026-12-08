import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import type { MonthFigure } from "../../api/types";
import { monthLong, monthShort, plural } from "../../lib/format";

export function DealsWonTooltip({ active, payload }: { active?: boolean; payload?: { payload: MonthFigure }[] }) {
  if (!active || !payload?.length) return null;
  const m = payload[0].payload;
  return (
    <div className="chart-tip">
      <span>
        {monthLong(m.month)}
        {m.current ? ", so far" : ""}
      </span>
      <b>{plural(m.deals_won, "deal")} won</b>
    </div>
  );
}

export function DealsWonChart({ months }: { months: MonthFigure[] }) {
  return (
    <div style={{ height: 220, marginTop: 12 }} role="img" aria-label="Deals won by month, last 12 months">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={months} margin={{ top: 12, right: 4, bottom: 0, left: -18 }}>
          <CartesianGrid stroke="#EDF1F2" vertical={false} />
          <XAxis
            dataKey="month"
            tickFormatter={(m: string) => monthShort(m)[0]}
            tickLine={false}
            axisLine={false}
            interval={0}
            tick={{ fill: "#52707C", fontSize: 11, fontFamily: "Instrument Sans" }}
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "#52707C", fontSize: 11, fontFamily: "JetBrains Mono" }}
          />
          <Tooltip content={<DealsWonTooltip />} cursor={{ fill: "rgba(7, 59, 76, 0.05)" }} />
          <Bar dataKey="deals_won" radius={[8, 8, 0, 0]} maxBarSize={22} isAnimationActive={false}>
            {months.map((m) => (
              <Cell key={m.month} fill={m.current ? "#A3B4BA" : "#073B4C"} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
