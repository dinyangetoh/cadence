export function AumTrend() {
  const months = ["Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr"];
  const values = [15.2, 16.1, 16.8, 17.4, 18.2, 19.1, 19.81];
  const max = 21, min = 14, w = 340, h = 90;

  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h - ((v - min) / (max - min)) * h;
    return [x, y];
  });

  const pathD = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0]},${p[1]}`).join(" ");
  const areaD = `${pathD} L${w},${h} L0,${h} Z`;

  return (
    <div>
      <svg width={w} height={h + 24} className="overflow-visible">
        <defs>
          <linearGradient id="aumGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563EB" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={areaD} fill="url(#aumGrad)" />
        <path
          d={pathD}
          fill="none"
          stroke="#2563EB"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {pts.map(([x, y], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={i === pts.length - 1 ? 5 : 3}
            fill={i === pts.length - 1 ? "#2563EB" : "#fff"}
            stroke="#2563EB"
            strokeWidth={i === pts.length - 1 ? 0 : 2}
          />
        ))}
        {months.map((m, i) => {
          const x = (i / (months.length - 1)) * w;
          return (
            <text
              key={m}
              x={x}
              y={h + 20}
              textAnchor="middle"
              fontSize="11"
              fill="#9CA3AF"
              className="font-sans"
            >
              {m}
            </text>
          );
        })}
      </svg>
    </div>
  );
}
