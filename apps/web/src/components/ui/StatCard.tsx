import type { ReactNode } from "react";

interface StatCardProps {
  label: string;
  value: string | number;
  sub?: string;
  accent?: string; // hex color for text
  icon?: ReactNode;
}

export function StatCard({ label, value, sub, accent, icon }: StatCardProps) {
  return (
    <div className="rounded-[14px] bg-white px-[22px] py-5 shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
      <div className="flex items-start justify-between">
        <div className="text-[12px] font-semibold uppercase tracking-[0.3px] text-[#6B7280]">
          {label}
        </div>
        {icon && (
          <div
            className="opacity-70"
            style={{ color: accent || "#2563EB" }}
          >
            {icon}
          </div>
        )}
      </div>
      <div
        className="my-2.5 text-[30px] font-bold tracking-[-0.5px]"
        style={{ color: accent || "#0F1B3D" }}
      >
        {value}
      </div>
      {sub && <div className="text-[12px] text-[#9CA3AF]">{sub}</div>}
    </div>
  );
}
