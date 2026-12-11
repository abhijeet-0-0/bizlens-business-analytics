import { useId } from "react";
import { useReducedMotion } from "framer-motion";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { axisLabel, money, numeric, percent } from "../services/format";
import { Empty } from "./ui";
const palette = [
  "#15936d",
  "#557ed0",
  "#d8a54e",
  "#65b799",
  "#8f7bc3",
  "#5d9cad",
  "#dda085",
  "#6a788d",
];
const axis = { fill: "var(--muted)", fontSize: 11 };
const grid = "var(--line)";
const label = (value) => String(value).replaceAll("_", " ");
function Hover({ active, payload, label: heading, format }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      {heading != null && <strong>{axisLabel(String(heading))}</strong>}
      {payload.map((point, index) => (
        <div key={index}>
          <span>{label(point.name)}</span>
          <b>{format(point.value, point)}</b>
        </div>
      ))}
    </div>
  );
}
export function Trend({
  data,
  series = [
    ["revenue", "Revenue"],
    ["profit", "Net profit"],
  ],
  type = "area",
  currency,
  unit = "money",
  height = 290,
  domain,
  reference,
}) {
  const unique = useId().replaceAll(":", "");
  const reduced = useReducedMotion();
  if (!data?.length) return <Empty />;
  const Chart =
    type === "bar" ? BarChart : type === "line" ? LineChart : AreaChart;
  const Mark = type === "bar" ? Bar : type === "line" ? Line : Area;
  const format =
    unit === "number"
      ? (value) => numeric(value)
      : (value) => money(value, currency, true);
  const tooltip =
    unit === "number"
      ? (value) => numeric(value)
      : (value) => money(value, currency);
  return (
    <div className="chart" style={{ height }}>
      <ResponsiveContainer
        width="100%"
        height={height}
        minWidth={0}
        minHeight={0}
      >
        <Chart data={data} margin={{ top: 13, right: 12, left: 3, bottom: 2 }}>
          <defs>
            {series.map(([key, , color], index) => (
              <linearGradient
                id={unique + key}
                key={key}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="0%"
                  stopColor={color || palette[index]}
                  stopOpacity={0.24}
                />
                <stop
                  offset="100%"
                  stopColor={color || palette[index]}
                  stopOpacity={0.025}
                />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid stroke={grid} vertical={false} strokeDasharray="4 4" />
          <XAxis
            dataKey="label"
            tickFormatter={axisLabel}
            tick={axis}
            axisLine={false}
            tickLine={false}
            minTickGap={16}
            tickMargin={11}
          />
          <YAxis
            domain={domain}
            tickFormatter={format}
            tick={axis}
            tickLine={false}
            axisLine={false}
            width={62}
          />
          <Tooltip content={<Hover format={tooltip} />} />
          {series.length > 1 && (
            <Legend
              iconType="circle"
              iconSize={8}
              wrapperStyle={{ fontSize: 11, paddingTop: 14 }}
            />
          )}
          {reference != null && (
            <ReferenceLine
              x={reference}
              stroke="#d8a54e"
              strokeDasharray="4 3"
            />
          )}
          {series.map(([key, name, color], index) => (
            <Mark
              key={key}
              dataKey={key}
              name={name}
              type="monotone"
              stroke={color || palette[index]}
              strokeWidth={type === "bar" ? 0 : 2.3}
              fill={
                type === "area"
                  ? `url(#${unique + key})`
                  : color || palette[index]
              }
              dot={false}
              radius={type === "bar" ? [5, 5, 0, 0] : undefined}
              isAnimationActive={!reduced}
              animationDuration={420}
            />
          ))}
        </Chart>
      </ResponsiveContainer>
    </div>
  );
}
export function Donut({
  data,
  currency,
  valueKey = "revenue",
  totalLabel = "Revenue",
}) {
  const reduced = useReducedMotion();
  const total = data?.reduce((sum, row) => sum + row[valueKey], 0);
  if (!total) return <Empty />;
  return (
    <div className="donut-layout">
      <div className="donut">
        <ResponsiveContainer
          width="100%"
          height={160}
          minWidth={0}
          minHeight={0}
        >
          <PieChart>
            <Pie
              data={data}
              nameKey="label"
              dataKey={valueKey}
              innerRadius="66%"
              outerRadius="91%"
              stroke="var(--surface)"
              strokeWidth={2}
              paddingAngle={2}
              isAnimationActive={!reduced}
              animationDuration={400}
            >
              {data.map((row, index) => (
                <Cell key={row.label} fill={palette[index % palette.length]} />
              ))}
            </Pie>
            <Tooltip
              content={<Hover format={(value) => money(value, currency)} />}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-total">
          <span>{totalLabel}</span>
          <b>{money(total, currency, true)}</b>
        </div>
      </div>
      <div className="donut-legend">
        {data.slice(0, 9).map((row, index) => (
          <div key={row.label}>
            <i style={{ background: palette[index % palette.length] }} />
            <span>{row.label}</span>
            <b>{percent((row[valueKey] / total) * 100)}</b>
          </div>
        ))}
      </div>
    </div>
  );
}
export function Rank({ data, currency }) {
  const reduced = useReducedMotion();
  if (!data?.length) return <Empty />;
  return (
    <div className="chart" style={{ height: 262 }}>
      <ResponsiveContainer width="100%" height={262} minWidth={0} minHeight={0}>
        <BarChart
          data={data}
          layout="vertical"
          margin={{ right: 15, top: 7, bottom: 3, left: 1 }}
          barSize={12}
        >
          <CartesianGrid
            stroke={grid}
            horizontal={false}
            strokeDasharray="4 4"
          />
          <XAxis
            type="number"
            tick={axis}
            tickFormatter={(value) => money(value, currency, true)}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="label"
            tick={axis}
            width={110}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            content={<Hover format={(value) => money(value, currency)} />}
          />
          <Bar
            dataKey="revenue"
            name="Revenue"
            fill={palette[0]}
            radius={[0, 5, 5, 0]}
            isAnimationActive={!reduced}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
export function Pareto({ data, currency }) {
  const reduced = useReducedMotion();
  if (!data.length) return <Empty />;
  return (
    <div className="chart" style={{ height: 280 }}>
      <ResponsiveContainer width="100%" height={280} minWidth={0} minHeight={0}>
        <ComposedChart data={data} margin={{ right: 8, left: 4, top: 12 }}>
          <CartesianGrid vertical={false} stroke={grid} strokeDasharray="4 4" />
          <XAxis dataKey="rank" tick={axis} axisLine={false} tickLine={false} />
          <YAxis
            yAxisId="money"
            width={62}
            tick={axis}
            tickFormatter={(value) => money(value, currency, true)}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            yAxisId="pct"
            orientation="right"
            width={44}
            domain={[0, 100]}
            tick={axis}
            tickFormatter={(value) => value + "%"}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            labelFormatter={(rank) => data[rank - 1]?.label || rank}
            content={
              <Hover
                format={(value, point) =>
                  point.dataKey === "cumulative"
                    ? percent(value)
                    : money(value, currency)
                }
              />
            }
          />
          <ReferenceLine
            yAxisId="pct"
            y={80}
            stroke="#d8a54e"
            strokeDasharray="4 3"
          />
          <Bar
            yAxisId="money"
            dataKey="revenue"
            name="Revenue"
            fill={palette[0]}
            radius={[3, 3, 0, 0]}
            isAnimationActive={!reduced}
          />
          <Line
            yAxisId="pct"
            dataKey="cumulative"
            name="Cumulative share"
            stroke={palette[1]}
            strokeWidth={2}
            dot={false}
            isAnimationActive={!reduced}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
export function ScatterProfit({ data, currency }) {
  const reduced = useReducedMotion();
  if (!data.length) return <Empty />;
  return (
    <div className="chart" style={{ height: 280 }}>
      <ResponsiveContainer width="100%" height={280} minWidth={0} minHeight={0}>
        <ScatterChart margin={{ right: 16, top: 12 }}>
          <CartesianGrid stroke={grid} strokeDasharray="4 4" />
          <XAxis
            type="number"
            dataKey="revenue"
            name="Revenue"
            tick={axis}
            tickFormatter={(value) => money(value, currency, true)}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            type="number"
            width={62}
            dataKey="gross"
            name="Gross profit"
            tick={axis}
            tickFormatter={(value) => money(value, currency, true)}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            content={<Hover format={(value) => money(value, currency)} />}
          />
          <ReferenceLine y={0} stroke="#d8a54e" />
          <Scatter data={data} isAnimationActive={!reduced}>
            {data.map((row) => (
              <Cell
                key={row.id}
                fill={row.gross >= 0 ? palette[0] : "#d1656d"}
              />
            ))}
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
