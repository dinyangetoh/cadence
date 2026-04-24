import { relationshipHealth } from "./relationshipHealth";

export type PersonRow = {
  id: string;
  name: string;
  relationship_type: string;
  priority: string;
  contact_cadence_days: number;
  last_contact_date: Date | null;
  aum_usd: { toString(): string } | null;
  risk_level: string | null;
  life_event_notes: string | null;
  cultural_context: string | null;
  notes: string | null;
  renewal_date: Date | null;
};

export function mapPersonToOut(p: PersonRow) {
  return {
    id: p.id,
    name: p.name,
    relationship_type: p.relationship_type,
    priority: p.priority,
    contact_cadence_days: p.contact_cadence_days,
    last_contact_date: p.last_contact_date ? p.last_contact_date.toISOString().slice(0, 10) : null,
    aum_usd: p.aum_usd != null ? String(p.aum_usd) : null,
    risk_level: p.risk_level,
    life_event_notes: p.life_event_notes,
    cultural_context: p.cultural_context,
    notes: p.notes,
    renewal_date: p.renewal_date ? p.renewal_date.toISOString().slice(0, 10) : null,
    health: relationshipHealth(p),
  };
}
