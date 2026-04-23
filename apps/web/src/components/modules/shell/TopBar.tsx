import type { ReactNode } from "react";

interface TopBarProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

export function TopBar({ title, subtitle, actions }: TopBarProps) {
  return (
    <div className="mb-2 flex items-center justify-between px-8 pb-5 pt-7">
      <div>
        <h1 className="m-0 text-[22px] font-bold tracking-[-0.3px] text-[#0F1B3D]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-[13px] text-[#6B7280]">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex gap-2.5">{actions}</div>}
    </div>
  );
}
