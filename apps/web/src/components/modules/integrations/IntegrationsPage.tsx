"use client";

import { useState } from "react";

import { TopBar } from "@/components/modules/shell/TopBar";
import { INTEGRATIONS } from "@/lib/mockData";
import { useGoogleCalendarStartMutation } from "@/store/api/cadenceApi";

const LogoBox = ({ logo, color }: { logo: string; color: string }) => (
  <div
    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-mono text-[13px] font-extrabold text-blue-600"
    style={{ background: color || "#EFF6FF" }}
  >
    {logo}
  </div>
);

const logoColors: Record<string, string> = {
  RT: "#FEF2F2", WB: "#F0FDF4", SF: "#EFF6FF", PF: "#F5F3FF",
  GC: "#FEF2F2", OL: "#EFF6FF", ZM: "#EFF6FF", TE: "#F5F3FF",
  TG: "#EFF6FF", WA: "#F0FDF4", SL: "#FFF7ED",
  CS: "#EFF6FF", FI: "#FEF2F2", OR: "#F0FDF4", RZ: "#FFF7ED",
  GM: "#FEF2F2", GD: "#FFFBEB", DS: "#F5F3FF",
  CL: "#F5F3FF", AV: "#F0FDF4",
};

export function IntegrationsPage() {
  const [connected, setConnected] = useState<Record<string, boolean>>({ gcal: false, telegram: false });
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [startGoogle, { isLoading: googleStarting }] = useGoogleCalendarStartMutation();

  const allCategories = ["All", ...INTEGRATIONS.map((g) => g.category)];
  const totalConnected = Object.values(connected).filter(Boolean).length;

  const toggle = (id: string) => setConnected((c) => ({ ...c, [id]: !c[id] }));

  async function handleConnect(itemId: string, hasBadge?: string) {
    setGoogleError(null);
    if (hasBadge) return;
    if (itemId === "gcal") {
      try {
        const out = await startGoogle().unwrap();
        window.location.href = out.url;
      } catch {
        setGoogleError("Google Calendar OAuth could not start (check Nest Google OAuth env).");
      }
      return;
    }
    if (itemId === "telegram") {
      toggle(itemId);
      return;
    }
    setGoogleError("This integration has no connect API on the BFF yet.");
  }

  const filtered = INTEGRATIONS
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        item.name.toLowerCase().includes(search.toLowerCase()) ||
        item.desc.toLowerCase().includes(search.toLowerCase())
      ),
    }))
    .filter((group) =>
      (activeCategory === "All" || group.category === activeCategory) &&
      group.items.length > 0
    );

  return (
    <div className="box-border min-h-full pb-10">
      <TopBar
        title="Integrations"
        subtitle={`${totalConnected} connected · Sync your tools with Cadence`}
      />

      {/* Connected summary */}
      <div className="mb-6 flex gap-3 px-8">
        <div className="flex flex-1 items-center gap-3 rounded-xl border border-green-200 bg-green-50 px-[18px] py-3">
          <div className="h-2.5 w-2.5 shrink-0 rounded-full bg-green-500" />
          <div>
            <div className="text-[13px] font-bold text-[#0F1B3D]">Telegram</div>
            <div className="text-[11px] font-semibold text-green-500">Active · Voice notes & daily brief</div>
          </div>
        </div>
        <div className="flex flex-1 items-center gap-3 rounded-xl border border-green-200 bg-green-50 px-[18px] py-3">
          <div className="h-2.5 w-2.5 shrink-0 rounded-full bg-green-500" />
          <div>
            <div className="text-[13px] font-bold text-[#0F1B3D]">Google Calendar</div>
            <div className="text-[11px] font-semibold text-green-500">Active · Meeting detection & prompts</div>
          </div>
        </div>
        <div className="flex flex-1 items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-[18px] py-3">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#D97706" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <div>
            <div className="text-[13px] font-bold text-[#0F1B3D]">CRM not connected</div>
            <div className="text-[11px] font-semibold text-amber-600">Connect Redtail or Wealthbox to sync clients</div>
          </div>
        </div>
      </div>

      {googleError ? <p className="mb-4 px-8 text-[13px] text-red-600">{googleError}</p> : null}

      {/* Controls */}
      <div className="mb-7 flex flex-wrap items-center gap-4 px-8">
        <div className="relative flex-1 max-w-[340px]">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            className="w-full box-border rounded-lg border-1.5 border-gray-200 bg-white py-[9px] pl-[34px] pr-3 text-[13px] outline-none font-sans focus:border-blue-500"
            placeholder="Search integrations…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {allCategories.map((cat) => (
            <button
              key={cat}
              className={`whitespace-nowrap cursor-pointer rounded-lg border-1.5 px-3.5 py-[7px] text-[12px] font-semibold font-sans transition-colors
                ${activeCategory === cat ? "border-[#0D1B3E] bg-[#0D1B3E] text-white" : "border-gray-200 bg-white text-gray-500 hover:bg-gray-50"}`}
              onClick={() => setActiveCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Integration groups */}
      <div className="flex flex-col gap-8 px-8">
        {filtered.map((group) => (
          <div key={group.category}>
            <div className="mb-3 text-[13px] font-bold uppercase tracking-[0.5px] text-gray-400">
              {group.category}
            </div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-3">
              {group.items.map((item) => {
                const isConnected = connected[item.id];
                return (
                  <div
                    key={item.id}
                    className={`flex flex-col gap-3.5 rounded-xl border-1.5 p-[18px_20px] shadow-[0_1px_2px_rgba(0,0,0,0.06)]
                      ${isConnected ? "border-green-200 bg-[#FAFFFE]" : "border-transparent bg-white"}`}
                  >
                    <div className="flex gap-3.5 items-start">
                      <LogoBox logo={item.logo} color={logoColors[item.logo]} />
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[14px] font-bold text-gray-900">{item.name}</span>
                          {item.popular && !item.badge && (
                            <span className="rounded-[4px] bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-600">Popular</span>
                          )}
                          {item.badge && (
                            <span className="rounded-[4px] bg-gray-100 px-1.5 py-0.5 text-[10px] font-bold text-gray-500">{item.badge}</span>
                          )}
                        </div>
                        <div className="mt-1 text-[12px] leading-relaxed text-gray-500">{item.desc}</div>
                        {item.id !== "gcal" && item.id !== "telegram" ? (
                          <div className="mt-1 text-[11px] font-medium text-amber-700">BFF connect flow not available</div>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      {isConnected ? (
                        <div className="flex items-center gap-1.5">
                          <div className="h-1.5 w-1.5 rounded-full bg-green-500" />
                          <span className="text-[12px] font-semibold text-green-600">Connected</span>
                        </div>
                      ) : (
                        <div />
                      )}

                      {!item.badge ? (
                        <button
                          type="button"
                          disabled={googleStarting && item.id === "gcal"}
                          className={`cursor-pointer rounded-lg border-none px-4 py-[7px] text-[12px] font-bold transition-colors font-sans disabled:opacity-50
                            ${isConnected ? "bg-gray-100 text-gray-500 hover:bg-gray-200" : "bg-blue-600 text-white hover:bg-blue-700"}`}
                          onClick={() => {
                            if (item.badge) return;
                            if (item.id === "telegram") {
                              toggle(item.id);
                              return;
                            }
                            if (item.id === "gcal" && !isConnected) {
                              void handleConnect(item.id, item.badge);
                              return;
                            }
                            void handleConnect(item.id, item.badge);
                          }}
                        >
                          {googleStarting && item.id === "gcal"
                            ? "Redirecting…"
                            : isConnected
                              ? item.id === "telegram"
                                ? "Disconnect"
                                : "Connected"
                              : "Connect"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="cursor-not-allowed rounded-lg border-none bg-gray-100 px-3.5 py-[7px] text-[12px] font-semibold text-gray-400 font-sans"
                          disabled
                        >
                          {item.badge}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
