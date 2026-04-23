import type { components } from "@/lib/api-types";
import type { Client } from "@/lib/types";

type PersonOut = components["schemas"]["PersonOut"];

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

function daysSinceContact(last: string | null): number {
  if (!last) return 999;
  const t = new Date(`${last}T12:00:00Z`).getTime();
  return Math.max(0, Math.floor((Date.now() - t) / 86_400_000));
}

function normalizeRisk(r: string | null): "red" | "amber" | "green" {
  if (r === "red" || r === "amber" || r === "green") return r;
  return "green";
}

export function mapPersonOutToClient(p: PersonOut): Client {
  const aum = p.aum_usd != null && String(p.aum_usd) !== "" ? Number(p.aum_usd) : 0;
  return {
    id: p.id,
    name: p.name,
    initials: initialsFromName(p.name),
    aum,
    risk: normalizeRisk(p.risk_level),
    lastContact: daysSinceContact(p.last_contact_date),
    openItems: 0,
    renewal: null,
    cadence: p.contact_cadence_days,
    company: p.relationship_type,
    role: "",
    phone: "",
    email: "",
    commitments: [],
    interactions: [],
    lifeEvents: p.life_event_notes ? [p.life_event_notes] : [],
    notes: p.notes ?? "",
    healthScore: 50,
  };
}
