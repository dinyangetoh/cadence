"use client";

import { useState } from "react";
import { TopBar } from "@/components/modules/shell/TopBar";
import { ADVISOR } from "@/lib/mockData";

export function SettingsPage() {
  // Profile state
  // TODO: RTK Query - useGetProfile()
  const [name, setName] = useState(ADVISOR.name);
  const [firm, setFirm] = useState(ADVISOR.firm);
  const [email, setEmail] = useState("michael@adewealth.com");

  // Preferences state
  const [briefTime, setBriefTime] = useState(ADVISOR.brief_time);
  const [nudgesEnabled, setNudgesEnabled] = useState(true);
  const [briefEnabled, setBriefEnabled] = useState(true);

  // Model overrides state
  // TODO: RTK Query - useGetModelOverridesQuery() and usePatchModelOverridesMutation()
  const [overrides, setOverrides] = useState({
    concierge: "",
    memory: "",
    intelligence: "",
    companion: "",
    research: "",
    nudge: "",
    quality: "",
  });

  const handleOverrideChange = (field: keyof typeof overrides, value: string) => {
    setOverrides((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <div className="box-border min-h-full pb-10">
      <TopBar title="Settings" subtitle="Account, preferences and agent configuration" />

      <div className="flex items-start gap-5 px-8">
        {/* Left Column */}
        <div className="flex flex-1 flex-col gap-5">
          {/* Profile Card */}
          <div className="rounded-[14px] bg-white p-[22px_24px] shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
            <h2 className="mb-5 m-0 text-[15px] font-bold text-[#0F1B3D]">Profile</h2>
            
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.4px] text-gray-400">Advisor Name</label>
            <input
              className="mb-4 box-border block w-full rounded-lg border-1.5 border-gray-200 bg-white px-3.5 py-2.5 outline-none font-sans text-[13px] text-gray-900 focus:border-blue-500"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.4px] text-gray-400">Firm</label>
            <input
              className="mb-4 box-border block w-full rounded-lg border-1.5 border-gray-200 bg-white px-3.5 py-2.5 outline-none font-sans text-[13px] text-gray-900 focus:border-blue-500"
              value={firm}
              onChange={(e) => setFirm(e.target.value)}
            />
            
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.4px] text-gray-400">Email</label>
            <input
              className="mb-1 box-border block w-full rounded-lg border-1.5 border-gray-200 bg-white px-3.5 py-2.5 outline-none font-sans text-[13px] text-gray-900 focus:border-blue-500"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          {/* Intelligence Preferences Card */}
          <div className="rounded-[14px] bg-white p-[22px_24px] shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
            <h2 className="mb-5 m-0 text-[15px] font-bold text-[#0F1B3D]">Intelligence preferences</h2>
            
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.4px] text-gray-400">Morning Brief Delivery Time</label>
            <select
              className="mb-6 box-border block w-full rounded-lg border-1.5 border-gray-200 bg-white px-3.5 py-2.5 outline-none font-sans text-[13px] text-gray-900 focus:border-blue-500"
              value={briefTime}
              onChange={(e) => setBriefTime(e.target.value)}
            >
              <option value="07:00">07:00</option>
              <option value="07:30">07:30</option>
              <option value="08:00">08:00</option>
              <option value="08:30">08:30</option>
            </select>
            
            <div className="flex items-center justify-between mb-5">
              <div>
                <div className="text-[14px] font-bold text-gray-900">Proactive nudges</div>
                <div className="mt-0.5 text-[12px] text-gray-500">Max 2 nudges/day via Telegram when clients drift</div>
              </div>
              <ToggleSwitch checked={nudgesEnabled} onChange={() => setNudgesEnabled(!nudgesEnabled)} />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <div className="text-[14px] font-bold text-gray-900">Morning brief</div>
                <div className="mt-0.5 text-[12px] text-gray-500">Daily intelligence delivered at your configured time</div>
              </div>
              <ToggleSwitch checked={briefEnabled} onChange={() => setBriefEnabled(!briefEnabled)} />
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="flex flex-1 flex-col gap-5">
          {/* Agent Model Overrides */}
          <div className="rounded-[14px] bg-white p-[22px_24px] shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
            <h2 className="m-0 text-[15px] font-bold text-[#0F1B3D]">Agent model overrides</h2>
            <p className="mt-2 mb-6 text-[13px] leading-relaxed text-gray-500">
              Optional per-agent model names. Leave blank to use server defaults. Changes take effect on next conversation.
            </p>

            <ModelOverrideInput 
              label="CONCIERGE" 
              desc="Intent detection · ExecutionPlan" 
              value={overrides.concierge} 
              onChange={(v) => handleOverrideChange("concierge", v)} 
            />
            <ModelOverrideInput 
              label="MEMORY" 
              desc="Relationship graph · Entity extraction" 
              value={overrides.memory} 
              onChange={(v) => handleOverrideChange("memory", v)} 
            />
            <ModelOverrideInput 
              label="INTELLIGENCE" 
              desc="Morning brief · Book health scoring" 
              value={overrides.intelligence} 
              onChange={(v) => handleOverrideChange("intelligence", v)} 
            />
            <ModelOverrideInput 
              label="COMPANION" 
              desc="Core conversation · Context-specific advice" 
              value={overrides.companion} 
              onChange={(v) => handleOverrideChange("companion", v)} 
              placeholder="e.g. gpt-4.5"
            />
            <ModelOverrideInput 
              label="RESEARCH" 
              desc="RAG retrieval · Web search synthesis" 
              value={overrides.research} 
              onChange={(v) => handleOverrideChange("research", v)} 
            />
            <ModelOverrideInput 
              label="NUDGE" 
              desc="Proactive outreach evaluation" 
              value={overrides.nudge} 
              onChange={(v) => handleOverrideChange("nudge", v)} 
            />
            <ModelOverrideInput 
              label="QUALITY" 
              desc="Self-score node · Retry gate" 
              value={overrides.quality} 
              onChange={(v) => handleOverrideChange("quality", v)} 
              isLast={true}
            />
          </div>

          {/* LangSmith observability */}
          <div className="rounded-[14px] bg-[#F7F9FC] p-[22px_24px] shadow-[0_1px_2px_rgba(0,0,0,0.06)] border border-[#E5E7EB]">
            <h2 className="m-0 text-[15px] font-bold text-[#0F1B3D]">LangSmith observability</h2>
            <p className="mt-2 text-[13px] leading-relaxed text-[#4B5563]">
              Full traces visible in LangSmith. Every agent step, token count, and quality score captured 
              per run. Agent-as-a-Judge scores stored in <code className="bg-gray-200 px-1 py-0.5 rounded text-[12px]">agent_runs</code>.
            </p>
            <div className="mt-4 flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-green-500" />
              <span className="text-[12px] font-bold text-green-600">Tracing active</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Subcomponents

function ToggleSwitch({ checked, onChange }: { checked: boolean; onChange: () => void }) {
  return (
    <button
      className={`relative inline-flex h-6 w-11 cursor-pointer items-center rounded-full border-none transition-colors 
        ${checked ? "bg-blue-600" : "bg-gray-200"}`}
      onClick={onChange}
      role="switch"
      aria-checked={checked}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform 
          ${checked ? "translate-x-5" : "translate-x-1"}`}
      />
    </button>
  );
}

function ModelOverrideInput({
  label,
  desc,
  value,
  onChange,
  placeholder = "e.g. gpt-4o-mini",
  isLast = false
}: {
  label: string;
  desc: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  isLast?: boolean;
}) {
  return (
    <div className={isLast ? "" : "mb-4"}>
      <div className="flex justify-between items-center mb-1.5">
        <label className="text-[11px] font-bold uppercase tracking-[0.4px] text-gray-400">{label}</label>
        <span className="text-[11px] text-gray-400">{desc}</span>
      </div>
      <input
        className="box-border w-full rounded-lg border-1.5 border-gray-200 bg-white px-3.5 py-2.5 outline-none font-sans text-[13px] text-gray-900 focus:border-blue-500 placeholder:text-gray-300"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
