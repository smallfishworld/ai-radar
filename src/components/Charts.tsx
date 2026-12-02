import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TrendPoint } from '../types';
import { formatNumber } from '../lib/format';

const axisStyle = { fontSize: 10.5, fill: 'var(--faint)' };

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { value: number; name: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line-strong bg-panel px-2.5 py-1.5 text-[11px] text-ink shadow-soft">
      <div className="mb-0.5 text-faint">{label}</div>
      {payload.map((p) => (
        <div key={p.name} className="num">
          {p.name}: {p.value}
        </div>
      ))}
    </div>
  );
}

export function TrendArea({ data, height = 180 }: { data: TrendPoint[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 6, right: 4, left: -22, bottom: 0 }}>
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.28} />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--line)" vertical={false} />
        <XAxis dataKey="date" tickFormatter={(v: string) => v.slice(5)} tick={axisStyle} axisLine={false} tickLine={false} />
        <YAxis tick={axisStyle} axisLine={false} tickLine={false} width={38} allowDecimals={false} />
        <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'var(--line-strong)' }} />
        <Area type="monotone" dataKey="count" name="情报" stroke="var(--accent)" strokeWidth={1.8} fill="url(#trendFill)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function CategoryBars({ data, height = 220 }: { data: { label: string; count: number }[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="label" tick={axisStyle} axisLine={false} tickLine={false} width={92} />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--line)' }} />
        <Bar dataKey="count" name="条数" radius={[0, 4, 4, 0]} barSize={12}>
          {data.map((entry, index) => (
            <Cell key={entry.label} fill={index === 0 ? 'var(--accent)' : 'var(--line-strong)'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function TagBars({ data, height = 220 }: { data: { tag: string; count: number }[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 6, right: 4, left: -26, bottom: 0 }}>
        <CartesianGrid stroke="var(--line)" vertical={false} />
        <XAxis dataKey="tag" tick={{ ...axisStyle, fontSize: 10 }} interval={0} angle={-28} textAnchor="end" height={54} axisLine={false} tickLine={false} />
        <YAxis tick={axisStyle} axisLine={false} tickLine={false} allowDecimals={false} width={36} />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--line)' }} />
        <Bar dataKey="count" name="出现次数" radius={[3, 3, 0, 0]} barSize={18} fill="var(--accent)" opacity={0.85} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function GrowthList({ data }: { data: { name: string; growth: number }[] }) {
  const max = Math.max(...data.map((d) => d.growth), 1);
  return (
    <ul className="space-y-2.5">
      {data.map((item) => (
        <li key={item.name}>
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <span className="truncate text-[12px] text-muted">{item.name}</span>
            <span className="num shrink-0 text-[11.5px] text-[color:var(--accent)]">+{formatNumber(item.growth)}</span>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-elevated">
            <div className="h-full rounded-full bg-[color:var(--accent)]/70" style={{ width: `${Math.max(4, (item.growth / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
