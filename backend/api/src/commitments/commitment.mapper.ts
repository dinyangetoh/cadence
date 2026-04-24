export type CommitmentRow = {
  id: string;
  title: string;
  type: string;
  priority: string;
  due_date: Date | null;
  status: string;
  notes: string | null;
};

export function mapCommitmentToOut(c: CommitmentRow) {
  return {
    id: c.id,
    title: c.title,
    type: c.type,
    priority: c.priority,
    due_date: c.due_date ? c.due_date.toISOString().slice(0, 10) : null,
    status: c.status,
    notes: c.notes,
  };
}
