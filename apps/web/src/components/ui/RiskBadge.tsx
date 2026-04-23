export function RiskDot({ risk, size = 8 }: { risk: "red" | "amber" | "green"; size?: number }) {
  const colors = { red: "#EF4444", amber: "#F59E0B", green: "#10B981" };
  return (
    <span
      className="inline-block shrink-0 rounded-full"
      style={{ width: size, height: size, background: colors[risk] }}
    />
  );
}

export function RiskBadge({ risk }: { risk: "red" | "amber" | "green" }) {
  const map = {
    red: { bg: "bg-red-50", text: "text-red-500", label: "High Risk" },
    amber: { bg: "bg-amber-50", text: "text-amber-600", label: "Monitor" },
    green: { bg: "bg-green-50", text: "text-green-600", label: "Healthy" },
  };
  const { bg, text, label } = map[risk];
  return (
    <span
      className={`rounded-md px-2 py-[3px] text-[11px] font-bold tracking-[0.3px] ${bg} ${text}`}
    >
      {label}
    </span>
  );
}
