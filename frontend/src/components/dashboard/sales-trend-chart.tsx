"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney } from "@/lib/money";

export interface TrendPoint {
  date: string;
  sales: string;
}

function shortLabel(date: string): string {
  // "2026-12-03" → "3 Dec"
  const [, month, day] = date.split("-");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const m = months[Number(month) - 1] ?? month;
  return `${Number(day)} ${m}`;
}

/** Sales trend — clearly labelled as sales value (PRD §11). */
export function SalesTrendChart({
  data,
  currency = "NGN",
  ariaLabel,
}: {
  data: TrendPoint[];
  currency?: string;
  ariaLabel: string;
}) {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  if (!mounted || data.length === 0) return null;

  const max = Math.max(...data.map((d) => Number(d.sales) || 0), 1);
  const axisMax = Math.ceil(max / 1000) * 1000 || max;

  return (
    <div role="img" aria-label={ariaLabel} className="h-56 w-full sm:h-64">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
          <defs>
            <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#168568" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#168568" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 4" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={shortLabel}
            tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis
            domain={[0, axisMax]}
            tickFormatter={(v: number) =>
              v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)
            }
            tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={44}
          />
          <Tooltip
            cursor={{ stroke: "var(--border-strong)", strokeWidth: 1 }}
            contentStyle={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
              borderRadius: 10,
              fontSize: 13,
              color: "var(--text)",
              boxShadow: "var(--shadow-pop)",
            }}
            labelFormatter={(label) => shortLabel(String(label))}
            formatter={(value) => [formatMoney(Number(value), currency), "Sales"]}
          />
          <Area
            type="monotone"
            dataKey="sales"
            stroke="#168568"
            strokeWidth={2.25}
            fill="url(#salesFill)"
            dot={false}
            activeDot={{ r: 4, strokeWidth: 0 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
