export function relationshipHealth(
  person: { last_contact_date: Date | null; contact_cadence_days: number },
  today = new Date(),
): string {
  if (!person.last_contact_date) return "unknown";
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const lc = new Date(person.last_contact_date);
  const lcDay = new Date(lc.getFullYear(), lc.getMonth(), lc.getDate());
  const delta = Math.floor((t.getTime() - lcDay.getTime()) / 86400000);
  const cadence = person.contact_cadence_days;
  if (delta <= Math.max(0, cadence - 4)) return "ok";
  if (delta <= cadence) return "due";
  return "overdue";
}
