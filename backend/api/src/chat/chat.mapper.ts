type ThreadWithMessages = {
  id: string;
  title: string | null;
  last_message_at: Date | null;
  messages: { content: string }[];
};

export function mapThreadSummary(t: ThreadWithMessages) {
  return {
    thread_id: t.id,
    title: t.title,
    last_message_at: t.last_message_at ? t.last_message_at.toISOString() : null,
    preview: t.messages[0]?.content?.slice(0, 140) ?? null,
  };
}

type ChatMessageRow = {
  id: string;
  role: string;
  content: string;
  created_at: Date;
  agent_run_id: string | null;
};

export function mapChatMessageToOut(m: ChatMessageRow) {
  return {
    id: m.id,
    role: m.role,
    content: m.content,
    created_at: m.created_at.toISOString(),
    agent_run_id: m.agent_run_id,
  };
}
