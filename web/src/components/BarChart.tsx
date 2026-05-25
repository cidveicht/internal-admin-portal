/**
 * Small SVG bar chart. Considered Recharts and Chart.js; the dashboard only
 * needs two simple charts and the dependency cost wasn't worth it.
 */
interface Props {
  data: Array<{ label: string; value: number }>;
  height?: number;
  format?: (v: number) => string;
  ariaLabel?: string;
}

export function BarChart({
  data,
  height = 160,
  format = (v) => v.toFixed(2),
  ariaLabel = 'Bar chart',
}: Props) {
  if (data.length === 0) {
    return <p className="text-sm text-ink-500">No data to display.</p>;
  }
  const max = Math.max(...data.map(d => d.value), 1);
  const barWidth = 100 / data.length;

  return (
    <figure>
      <svg
        viewBox={`0 0 100 ${height}`}
        preserveAspectRatio="none"
        className="w-full"
        style={{ height }}
        role="img"
        aria-label={ariaLabel}
      >
        {data.map((d, i) => {
          const h = (d.value / max) * (height - 24);
          const x = i * barWidth + barWidth * 0.15;
          const y = height - 18 - h;
          const w = barWidth * 0.7;
          return (
            <g key={i}>
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                fill="rgb(58 109 240)"
                rx="0.5"
              >
                <title>{`${d.label}: ${format(d.value)}`}</title>
              </rect>
            </g>
          );
        })}
        {data.map((d, i) => (
          <text
            key={`l${i}`}
            x={i * barWidth + barWidth / 2}
            y={height - 4}
            textAnchor="middle"
            fontSize="3.5"
            fill="rgb(107 107 122)"
          >
            {d.label}
          </text>
        ))}
      </svg>
    </figure>
  );
}
