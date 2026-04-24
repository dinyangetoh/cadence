type InteractionRow = {
  id: string;
  person_id: string;
  channel: string;
  summary: string;
  sentiment: string | null;
  occurred_at: Date;
};

export function mapInteractionToOut(i: InteractionRow) {
  return {
    id: i.id,
    person_id: i.person_id,
    channel: i.channel,
    summary: i.summary,
    sentiment: i.sentiment,
    occurred_at: i.occurred_at.toISOString(),
  };
}
