"use client";

import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";

import { TopBar } from "@/components/modules/shell/TopBar";
import { ADVISOR } from "@/lib/mockData";
import { useGetModelOverridesQuery, usePatchModelOverridesMutation } from "@/store/api/cadenceApi";

const OVERRIDE_KEYS = [
  "concierge",
  "memory",
  "intelligence",
  "companion",
  "research",
  "nudge",
  "quality",
] as const;

type OverrideState = Record<(typeof OVERRIDE_KEYS)[number], string>;

function emptyOverrides(): OverrideState {
  return {
    concierge: "",
    memory: "",
    intelligence: "",
    companion: "",
    research: "",
    nudge: "",
    quality: "",
  };
}

function overridesFromApi(raw: Record<string, unknown> | undefined): OverrideState {
  const o = emptyOverrides();
  if (!raw) return o;
  for (const k of OVERRIDE_KEYS) {
    const v = raw[k];
    o[k] = v == null ? "" : String(v);
  }
  return o;
}

export function SettingsPage() {
  const { data: session } = useSession();
  const [name, setName] = useState(ADVISOR.name);
  const [firm, setFirm] = useState(ADVISOR.firm);

  const [briefTime, setBriefTime] = useState(ADVISOR.brief_time);
  const [nudgesEnabled, setNudgesEnabled] = useState(true);
  const [briefEnabled, setBriefEnabled] = useState(true);

  const [overrides, setOverrides] = useState<OverrideState>(emptyOverrides);
  const [modelsSaved, setModelsSaved] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);

  const { data: modelsData, isLoading: modelsLoading } = useGetModelOverridesQuery();
  const [patchModels, { isLoading: modelsSaving }] = usePatchModelOverridesMutation();

  useEffect(() => {
    if (!modelsData?.model_overrides) return;
    setOverrides(overridesFromApi(modelsData.model_overrides as Record<string, unknown>));
  }, [modelsData]);

  const email = session?.user?.email ?? "—";

  const handleOverrideChange = (field: keyof OverrideState, value: string) => {
    setOverrides((prev) => ({ ...prev, [field]: value }));
  };

  async function saveModelOverrides() {
    setModelsError(null);
    const model_overrides: Record<string, unknown> = {};
    for (const k of OVERRIDE_KEYS) {
      const v = overrides[k].trim();
      if (v) model_overrides[k] = v;
    }
    try {
      await patchModels({ model_overrides }).unwrap();
      setModelsSaved(true);
      setTimeout(() => setModelsSaved(false), 2000);
    } catch {
      setModelsError("Could not save model overrides.");
    }
  }

  return (
    <div className="box-border min-h-full pb-10">
      <TopBar title="Settings" subtitle="Account, preferences and agent configuration" />

      <div className="flex items-start gap-5 px-8">
        <div className="flex flex-1 flex-col gap-5">
          <div className="rounded-[14px] bg-white p-[22px_24px] shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
            <h2 className="mb-5 m-0 text-[15px] font-bold text-[#0F1B3D]">Profile</h2>
            <p className="mb-4 rounded-lg bg-[#F8F9FB] p-3 text-[12px] leading-relaxed text-[#6B7280]">
              Name and firm are not persisted yet (no BFF profile endpoint). Email comes from your session.
            </p>

            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.4px] text-gray-400">Advisor Name</label>
            <input
              className="mb-4 box-border block w-full rounded-lg border-1.5 border-gray-200 bg-white px-3.5 py-2.5 font-sans text-[13px] text-gray-900 focus:border-blue-500"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />

            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.4px] text-gray-400">Firm</label>
            <input
              className="mb-4 box-border block w-full rounded-lg border-1.5 border-gray-200 bg-white px-3.5 py-2.5 font-sans text-[13px] text-gray-900 focus:border-blue-500"
              value={firm}
              onChange={(e) => setFirm(e.target.value)}
            />

            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.4px] text-gray-400">Email</label>
            <input
              className="mb-1 box-border block w-full rounded-lg border-1.5 border-gray-200 bg-gray-50 px-3.5 py-2.5 font-sans text-[13px] text-gray-700"
              type="email"
              readOnly
              value={email}
            />
          </div>

          <div className="rounded-[14px] bg-white p-[22px_24px] shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
            <h2 className="mb-5 m-0 text-[15px] font-bold text-[#0F1B3D]">Intelligence preferences</h2>
            <p className="mb-4 text-[12px] leading-relaxed text-[#6B7280]">
              Delivery time and toggles are local only until a settings profile API exists on Nest.
            </p>

            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.4px] text-gray-400">Morning Brief Delivery Time</label>
            <select
              className="mb-6 box-border block w-full rounded-lg border-1.5 border-gray-200 bg-white px-3.5 py-2.5 font-sans text-[13px] text-gray-900 focus:border-blue-500"
              value={briefTime}
              onChange={(e) => setBriefTime(e.target.value)}
            >
              <option value="07:00">07:00</option>
              <option value="07:30">07:30</option>
              <option value="08:00">08:00</option>
              <option value="08:30">08:30</option>
            </select>

            <div className="mb-5 flex items-center justify-between">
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

        <div className="flex flex-1 flex-col gap-5">
          <div className="rounded-[14px] bg-white p-[22px_24px] shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
            <h2 className="m-0 text-[15px] font-bold text-[#0F1B3D]">Agent model overrides</h2>
            <p className="mb-6 mt-2 text-[13px] leading-relaxed text-gray-500">
              Optional per-agent model names. Leave blank to use server defaults. Changes take effect on next conversation.
            </p>

            {modelsLoading ? <p className="mb-4 text-[13px] text-gray-500">Loading overrides…</p> : null}
            {modelsError ? <p className="mb-4 text-[13px] text-red-600">{modelsError}</p> : null}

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

            <button
              type="button"
              disabled={modelsSaving}
              onClick={() => void saveModelOverrides()}
              className={`mt-4 w-full cursor-pointer rounded-lg border-none px-4 py-2.5 font-sans text-[13px] font-semibold text-white transition-colors disabled:opacity-50 ${
                modelsSaved ? "bg-green-600" : "bg-[#0D1B3E] hover:bg-[#152a5c]"
              }`}
            >
              {modelsSaved ? "Saved" : modelsSaving ? "Saving…" : "Save model overrides"}
            </button>
          </div>

          <div className="rounded-[14px] border border-[#E5E7EB] bg-[#F7F9FC] p-[22px_24px] shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
            <h2 className="m-0 text-[15px] font-bold text-[#0F1B3D]">LangSmith observability</h2>
            <p className="mt-2 text-[13px] leading-relaxed text-[#4B5563]">
              Full traces visible in LangSmith. Every agent step, token count, and quality score captured per run.
              Agent-as-a-Judge scores are stored in the agent_runs store on the AI backend.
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

function ToggleSwitch({ checked, onChange }: { checked: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      className={`relative inline-flex h-6 w-11 cursor-pointer items-center rounded-full border-none transition-colors ${
        checked ? "bg-blue-600" : "bg-gray-200"
      }`}
      onClick={onChange}
      role="switch"
      aria-checked={checked}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-5" : "translate-x-1"
        }`}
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
  isLast = false,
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
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-[0.4px] text-gray-400">{label}</span>
        <span className="text-[11px] text-gray-400">{desc}</span>
      </div>
      <input
        className="box-border w-full rounded-lg border-1.5 border-gray-200 bg-white px-3.5 py-2.5 font-sans text-[13px] text-gray-900 outline-none placeholder:text-gray-300 focus:border-blue-500"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
