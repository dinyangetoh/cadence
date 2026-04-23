import Link from "next/link";
import type { ReactNode } from "react";

const navLinkClass =
  "block rounded-[var(--radius-cadence)] px-2.5 py-2 text-sm font-medium text-cadence-muted transition-colors hover:bg-cadence-bg hover:text-cadence-text hover:no-underline";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen grid-cols-[220px_1fr]">
      <nav className="flex flex-col gap-2 border-r border-cadence-border bg-cadence-surface px-4 py-6">
        <div className="mb-4 flex items-center gap-2 text-base font-bold text-cadence-text">
          <span>⬤</span> Cadence
        </div>
        <Link className={navLinkClass} href="/">
          Home
        </Link>
        <Link className={navLinkClass} href="/inbox">
          Inbox
        </Link>
        <Link className={navLinkClass} href="/people">
          People
        </Link>
        <Link className={navLinkClass} href="/commitments">
          Commitments
        </Link>
        <Link className={navLinkClass} href="/settings">
          Settings
        </Link>
      </nav>
      <div className="main-content flex max-w-[820px] flex-col px-8 py-7">{children}</div>
    </div>
  );
}
