import type { ReactNode } from "react";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <aside className="flex min-h-[44vh] flex-col justify-between bg-[#0D1B3E] px-8 py-10 text-white lg:min-h-screen lg:w-[58%] lg:max-w-[720px] lg:shrink-0">
        <div>
          <div className="mb-10 flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-[15px] font-extrabold text-white">
              C
            </div>
            <span className="text-[17px] font-bold tracking-tight">Cadence</span>
          </div>
          <h1 className="m-0 max-w-xl text-[28px] font-bold leading-tight tracking-tight lg:text-[32px]">
            Protect your revenue.
            <br />
            Every relationship, every day.
          </h1>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-white/70">
            Cadence monitors your entire book of business, surfaces who needs attention today, and tells you exactly why —
            before a client goes quiet.
          </p>
          <div className="mt-8 max-w-xl rounded-2xl bg-white/5 p-5 backdrop-blur-sm">
            <p className="m-0 text-[15px] italic leading-relaxed text-white/90">
              &ldquo;I used to lose sleep not knowing which client was drifting. Now I know before they do.&rdquo;
            </p>
            <div className="mt-4 flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[12px] font-bold">
                RA
              </div>
              <div>
                <div className="text-[13px] font-semibold">Rachel Abramowitz</div>
                <div className="text-[12px] text-white/50">Independent RIA · $48M AUM</div>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-10 grid grid-cols-3 gap-4 border-t border-white/10 pt-8 lg:mt-14">
          {[
            ["$2.4M", "avg AUM recovered"],
            ["134→8", "days avg gap reduced"],
            ["92%", "brief delivery rate"],
          ].map(([v, l]) => (
            <div key={l}>
              <div className="text-lg font-bold lg:text-xl">{v}</div>
              <div className="mt-1 text-[11px] text-white/50">{l}</div>
            </div>
          ))}
        </div>
      </aside>
      <main className="flex flex-1 items-start justify-center bg-[#F0F2F7] px-4 py-10 lg:items-center lg:px-8 lg:py-12">
        <div className="w-full max-w-[440px]">{children}</div>
      </main>
    </div>
  );
}
