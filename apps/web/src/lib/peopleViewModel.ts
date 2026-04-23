import type { components } from "@/lib/api-types";
import type { Client } from "@/lib/types";

export type BookRisk = "red" | "amber" | "green";

export type PeopleCardModel = {
  id: string;
  name: string;
  initials: string;
  company: string;
  aum: number;
  risk: BookRisk;
  contactStatus: "ok" | "overdue";
  cadenceDays: number;
  priorityLabel: string;
  lastContactDays: number | null;
  lastContactIso: string | null;
  openItems: number;
  renewalDays: number | null;
  lifeContext: string | null;
  notes: string | null;
  healthScore: number;
};

type PersonOut = components["schemas"]["PersonOut"];

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function parseRisk(r: string | null | undefined): BookRisk {
  if (r === "red" || r === "amber" || r === "green") return r;
  return "green";
}

function daysSince(iso: string | null): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.floor((Date.now() - t) / 86400000);
}

function renewalDaysFrom(iso: string | null): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.ceil((t - Date.now()) / 86400000);
}

export function clientToPeopleCard(c: Client): PeopleCardModel {
  const contactStatus: "ok" | "overdue" = c.lastContact > c.cadence * 1.2 ? "overdue" : "ok";
  const lastIso =
    c.lastContact != null
      ? new Date(Date.now() - c.lastContact * 86400000).toISOString().slice(0, 10)
      : null;
  return {
    id: c.id,
    name: c.name,
    initials: c.initials,
    company: c.company,
    aum: c.aum,
    risk: c.risk,
    contactStatus,
    cadenceDays: c.cadence,
    priorityLabel: "high",
    lastContactDays: c.lastContact,
    lastContactIso: lastIso,
    openItems: c.openItems,
    renewalDays: c.renewal,
    lifeContext: c.lifeEvents.length ? c.lifeEvents.join(". ") : null,
    notes: c.notes || null,
    healthScore: c.healthScore,
  };
}

export function personToPeopleCard(p: PersonOut): PeopleCardModel {
  const risk = parseRisk(p.risk_level);
  const days = daysSince(p.last_contact_date);
  const cadence = p.contact_cadence_days || 30;
  const contactStatus: "ok" | "overdue" =
    days != null && days > cadence * 1.2 ? "overdue" : "ok";
  const aum = p.aum_usd != null ? Number(p.aum_usd) : 0;
  const renewal = renewalDaysFrom(p.renewal_date);
  const score =
    risk === "red" ? 34 : risk === "amber" ? 61 : 86;
  return {
    id: p.id,
    name: p.name,
    initials: initialsFromName(p.name),
    company: p.relationship_type || "—",
    aum,
    risk,
    contactStatus,
    cadenceDays: cadence,
    priorityLabel: p.priority || "—",
    lastContactDays: days,
    lastContactIso: p.last_contact_date,
    openItems: 0,
    renewalDays: renewal != null && renewal > 0 ? renewal : null,
    lifeContext: p.life_event_notes,
    notes: p.notes,
    healthScore: score,
  };
}
