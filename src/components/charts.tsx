import {
  Area,
  AreaChart,
  Bar,
  BarChart as RBarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export const CHART_COLORS = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#14b8a6', '#f97316', '#64748b', '#ef4444'];

const tooltipStyle = {
  borderRadius: 12,
  border: '1px solid #e2e8f0',
  boxShadow: '0 12px 32px -12px rgba(15,23,42,0.25)',
  fontSize: 12,
  padding: '10px 12px',
};

const axisTick = { fontSize: 11, fill: '#6b7485' };

export interface SeriesDef {
  key: string;
  color: string;
  name?: string;
}

export function DonutChart({
  data,
  height = 230,
  centerLabel,
  centerValue,
}: {
  data: { name: string; value: number; color?: string }[];
  height?: number;
  centerLabel?: string;
  centerValue?: string;
}) {
  const total = data.reduce((a, b) => a + b.value, 0);
  return (
    <div className="relative w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="88%" paddingAngle={2} stroke="none">
            {data.map((entry, i) => (
              <Cell key={entry.name} fill={entry.color || CHART_COLORS[i % CHART_COLORS.length]} />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} formatter={(value: number | string, name: string) => [`${value} (${total ? Math.round((Number(value) / total) * 100) : 0}%)`, name]} />
          <Legend verticalAlign="bottom" iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, color: '#4b5567', paddingTop: 8 }} />
        </PieChart>
      </ResponsiveContainer>
      {(centerValue || centerLabel) && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-8">
          <span className="font-display text-2xl font-bold text-ink-900">{centerValue}</span>
          <span className="text-[11px] font-medium text-ink-500">{centerLabel}</span>
        </div>
      )}
    </div>
  );
}

export function BarChart({
  data,
  xKey,
  series,
  height = 240,
  stacked = false,
  horizontal = false,
}: {
  data: Record<string, string | number>[];
  xKey: string;
  series: SeriesDef[];
  height?: number;
  stacked?: boolean;
  horizontal?: boolean;
}) {
  if (horizontal) {
    return (
      <div className="w-full" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <RBarChart data={data} layout="vertical" margin={{ top: 4, right: 18, left: 8, bottom: 0 }} barCategoryGap="26%">
            <CartesianGrid horizontal={false} stroke="#eef0f4" />
            <XAxis type="number" tick={axisTick} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey={xKey} tick={{ ...axisTick, fill: '#343d50' }} axisLine={false} tickLine={false} width={118} />
            <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(99,102,241,0.06)' }} />
            {series.map((s) => (
              <Bar key={s.key} dataKey={s.key} name={s.name || s.key} fill={s.color} radius={[0, 6, 6, 0]} barSize={14} stackId={stacked ? 'a' : undefined} />
            ))}
          </RBarChart>
        </ResponsiveContainer>
      </div>
    );
  }
  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <RBarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke="#eef0f4" />
          <XAxis dataKey={xKey} tick={axisTick} axisLine={false} tickLine={false} interval="preserveStartEnd" />
          <YAxis tick={axisTick} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(99,102,241,0.06)' }} />
          {series.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, color: '#4b5567' }} />}
          {series.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.name || s.key} fill={s.color} radius={[6, 6, 0, 0]} barSize={series.length > 1 ? 16 : 28} stackId={stacked ? 'a' : undefined} />
          ))}
        </RBarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TrendChart({
  data,
  xKey,
  series,
  height = 240,
  showLegend = true,
}: {
  data: Record<string, string | number>[];
  xKey: string;
  series: SeriesDef[];
  height?: number;
  showLegend?: boolean;
}) {
  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <defs>
            {series.map((s) => (
              <linearGradient key={s.key} id={`grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity={0.28} />
                <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid vertical={false} stroke="#eef0f4" />
          <XAxis dataKey={xKey} tick={axisTick} axisLine={false} tickLine={false} interval="preserveStartEnd" />
          <YAxis tick={axisTick} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip contentStyle={tooltipStyle} />
          {showLegend && series.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, color: '#4b5567' }} />}
          {series.map((s) => (
            <Area key={s.key} type="monotone" dataKey={s.key} name={s.name || s.key} stroke={s.color} strokeWidth={2.2} fill={`url(#grad-${s.key})`} dot={false} activeDot={{ r: 4 }} />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function FunnelBars({ data }: { data: { label: string; value: number; color: string }[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="space-y-3">
      {data.map((d) => (
        <div key={d.label} className="flex items-center gap-3">
          <span className="w-20 shrink-0 text-xs font-medium text-ink-500">{d.label}</span>
          <div className="h-8 flex-1 overflow-hidden rounded-lg bg-ink-100/70">
            <div className="flex h-full items-center justify-end rounded-lg px-2.5 text-[11px] font-bold text-white transition-all duration-500" style={{ width: `${Math.max(10, (d.value / max) * 100)}%`, background: d.color }}>
              {d.value}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
