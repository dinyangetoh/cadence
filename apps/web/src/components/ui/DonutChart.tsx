import { Client } from "@/lib/types";

export function DonutChart({ clients }: { clients: Client[] }) {
  const red = clients.filter(c => c.risk === "red").length;
  const amber = clients.filter(c => c.risk === "amber").length;
  const green = clients.filter(c => c.risk === "green").length;
  const total = clients.length;

  const cx = 90, cy = 90, r = 68, strokeW = 22;
  const circumference = 2 * Math.PI * r;

  const segments = [
    { value: red, color: "#EF4444", label: "High Risk" },
    { value: amber, color: "#F59E0B", label: "Monitor" },
    { value: green, color: "#10B981", label: "Healthy" },
  ];

  let offset = 0;
  const arcs = segments.map(seg => {
    const frac = total > 0 ? seg.value / total : 0;
    const dash = frac * circumference;
    const dasharray = `${Math.max(0, dash - 2)} ${circumference - dash + 2}`;
    const arc = { ...seg, dasharray, offset: circumference - offset };
    offset += dash;
    return arc;
  });

  return (
    <div className="flex items-center gap-6">
      <svg width="180" height="180" viewBox="0 0 180 180" className="overflow-visible">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#F3F4F6" strokeWidth={strokeW} />
        {arcs.map((arc, i) => (
          <circle
            key={i}
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={arc.color}
            strokeWidth={strokeW}
            strokeDasharray={arc.dasharray}
            strokeDashoffset={arc.offset}
            strokeLinecap="butt"
            className="origin-center -rotate-90"
          />
        ))}
        <text x={cx} y={cy - 8} textAnchor="middle" fill="#0F1B3D" fontSize="28" fontWeight="700" className="font-sans">
          {total}
        </text>
        <text x={cx} y={cy + 14} textAnchor="middle" fill="#9CA3AF" fontSize="11" className="font-sans">
          clients
        </text>
      </svg>
      <div className="flex flex-col gap-3.5">
        {segments.map(seg => (
          <div key={seg.label} className="flex items-center gap-2.5">
            <div
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: seg.color }}
            />
            <div className="text-[13px] font-semibold text-[#374151]">
              {seg.value} <span className="font-normal text-[#9CA3AF]">{seg.label}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
