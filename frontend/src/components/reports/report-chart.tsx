"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney } from "@/lib/money";
import type { ReportSeriesPoint } from "@/services/report-normalize";

/** Horizontal bar chart for report series (values are decimal strings). */
export function ReportBarChart({
  points,
  currency,
  height = 280,
  valueLabel = "Value",
}: {
  points: ReportSeriesPoint[];
  currency: string;
  height?: number;
  valueLabel?: string;
}) {
  const data = React.useMemo(
    () => points.map((point) => ({ ...point, numeric: Number(point.value) })),
    [points],
  );

  const max = data.reduce((acc, point) => Math.max(acc, point.numeric), 0);
  const tickWidth = max >= 1_000_000 ? 76 : max >= 10_000 ? 64 : 52;

  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 4, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
            interval="preserveStartEnd"
            minTickGap={24}
          />
          <YAxis
            width={tickWidth}
            tick={{ fontSize: 11, fill: "var(--text-secondary)" }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) =>
              max >= 1_000_000
                ? `${(value / 1_000_000).toFixed(1)}M`
                : max >= 10_000
                  ? `${(value / 1_000).toFixed(0)}k`
                  : String(value)
            }
          />
          <Tooltip
            cursor={{ fill: "var(--muted)" }}
            contentStyle={{
              borderRadius: 12,
              border: "1px solid var(--border)",
              background: "var(--surface)",
              color: "var(--text)",
              fontSize: 13,
              boxShadow: "0 4px 16px rgba(16,28,44,0.12)",
            }}
            formatter={(value) => [formatMoney(Number(value ?? 0), currency), valueLabel]}
          />
          <Bar dataKey="numeric" fill="var(--green)" radius={[6, 6, 0, 0]} maxBarSize={48} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
