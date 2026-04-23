import Link from "next/link";

export function HomePage() {
  return (
    <main>
      <h1>Welcome to Cadence</h1>
      <p className="mb-6 text-cadence-muted">Your work has systems. Now your life does too.</p>
      <div className="grid max-w-[560px] grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3.5">
        <Link href="/inbox" className="no-underline">
          <div className="rounded-[var(--radius-cadence)] border border-cadence-border bg-cadence-surface p-4 shadow-[var(--shadow-cadence)]">
            <div className="mb-1 text-[0.95rem] font-semibold text-cadence-text">💬 Inbox</div>
            <div className="text-xs text-cadence-muted">Chat with your AI relationship companion</div>
          </div>
        </Link>
        <Link href="/people" className="no-underline">
          <div className="rounded-[var(--radius-cadence)] border border-cadence-border bg-cadence-surface p-4 shadow-[var(--shadow-cadence)]">
            <div className="mb-1 text-[0.95rem] font-semibold text-cadence-text">👥 People</div>
            <div className="text-xs text-cadence-muted">Your relationship graph and health scores</div>
          </div>
        </Link>
        <Link href="/commitments" className="no-underline">
          <div className="rounded-[var(--radius-cadence)] border border-cadence-border bg-cadence-surface p-4 shadow-[var(--shadow-cadence)]">
            <div className="mb-1 text-[0.95rem] font-semibold text-cadence-text">📅 Commitments</div>
            <div className="text-xs text-cadence-muted">Daily brief, upcoming events, calendar</div>
          </div>
        </Link>
        <Link href="/settings" className="no-underline">
          <div className="rounded-[var(--radius-cadence)] border border-cadence-border bg-cadence-surface p-4 shadow-[var(--shadow-cadence)]">
            <div className="mb-1 text-[0.95rem] font-semibold text-cadence-text">⚙️ Settings</div>
            <div className="text-xs text-cadence-muted">Model overrides and preferences</div>
          </div>
        </Link>
      </div>
      <p className="mt-8 text-[0.85rem] text-cadence-muted">
        <Link href="/login">Log in</Link> · <Link href="/signup">Sign up</Link>
      </p>
    </main>
  );
}
