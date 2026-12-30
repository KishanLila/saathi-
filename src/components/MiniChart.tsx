export function MiniChart({ values }: { values: number[] }) {
  if (!values.length) return <span className="hint">No chart yet</span>;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values
    .map((value, i) => {
      const x = values.length === 1 ? 0 : (i / (values.length - 1)) * 120;
      const y = 36 - ((value - min) / span) * 32;
      return `${x},${y}`;
    })
    .join(" ");
  return (
    <svg className="mini-chart" viewBox="0 0 120 40" width="120" height="40" aria-hidden="true">
      <polyline fill="none" stroke="currentColor" strokeWidth="2" points={points} />
    </svg>
  );
}
