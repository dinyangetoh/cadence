// Cadence — Inbox (Companion Agent Chat)

const SEED_THREADS = [
  {
    id: "t1",
    title: "Grace Okafor — outreach strategy",
    preview: "134 days is a meaningful gap...",
    time: "07:34",
    unread: false,
    messages: [
      { role: "user", content: "I feel bad that I haven't called Grace in so long. It's been months.", ts: "07:32" },
      { role: "assistant", content: "134 days is a meaningful gap — and the timing actually works in your favour right now. Amara starts UT Austin in three weeks. Tuition costs, liquidity planning, potentially restructuring the portfolio for a 4-year draw — that's a real conversation that helps Grace, not just a check-in call.\n\nCall her this week and lead with Amara, not the portfolio.", ts: "07:34" },
    ]
  },
  {
    id: "t2",
    title: "Henderson renewal prep",
    preview: "You have one thing to resolve before that call...",
    time: "Yesterday",
    unread: false,
    messages: [
      { role: "user", content: "How do I handle the Henderson renewal next week without it feeling transactional?", ts: "16:20" },
      { role: "assistant", content: "You have one thing to resolve before that call: the alternative investment research you mentioned six weeks ago. Don't let him bring it up — you bring it up first, with a position ready.\n\nAdvisors who remember what they promised build the trust that makes renewals automatic. Get that research done in the next 48 hours and send it before the call. The renewal conversation becomes easy after that.", ts: "16:21" },
    ]
  },
  {
    id: "t3",
    title: "James Chen — trust gap",
    preview: "The 14-day gap on the infrastructure bond analysis...",
    time: "Mon",
    unread: false,
    messages: [
      { role: "user", content: "I think James might be looking at other advisors", ts: "09:14" },
      { role: "assistant", content: "The 14-day gap on the infrastructure bond analysis is the specific thing driving that feeling. Silence after a commitment is a trust signal — and James will have noticed.\n\nDon't wait for him to ask again. Send the analysis today with a brief note acknowledging the delay. Owning it directly is more trust-building than hoping he forgot.", ts: "09:15" },
    ]
  },
];

const COMPANION_SYSTEM = `You are Cadence — a relationship intelligence system for financial advisors.
You have access to Michael Adeyemi's book of business:
- Grace Okafor: $2.1M AUM, 134 days since last contact, daughter Amara starting UT Austin in 3 weeks. Risk: RED.
- James Chen: $890K AUM, bond analysis 14 days overdue. Risk: RED.
- David Henderson: $1.65M AUM, renewal in 12 days, alt investment research overdue 6 weeks. Risk: AMBER.
- Folake Bello: $3.2M AUM, business sold for $4.2M, deployment strategy due in 5 days. Risk: GREEN.
- Emmanuel Folarin: $3.8M AUM, 3 days since contact. Risk: GREEN.

You combine the precision of a chief of staff who has read every note with the warmth of the advisor's best instincts.
Be specific — reference clients by name, reference actual history and AUM. Be direct — one clear action, not a menu. Never give advice that could apply to any client. Keep responses under 120 words. Respond in plain paragraphs, no bullet points, no markdown headers.`;

const InboxPage = () => {
  const [threads, setThreads] = React.useState(SEED_THREADS);
  const [activeId, setActiveId] = React.useState("t1");
  const [input, setInput] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [newThreadModal, setNewThreadModal] = React.useState(false);
  const [newTitle, setNewTitle] = React.useState("");
  const messagesEndRef = React.useRef(null);

  const active = threads.find(t => t.id === activeId);

  React.useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.parentNode.scrollTop = messagesEndRef.current.parentNode.scrollHeight;
    }
  }, [active?.messages?.length, loading]);

  const send = async () => {
    if (!input.trim() || loading) return;
    const msg = input.trim();
    setInput("");
    setLoading(true);

    const userMsg = { role: "user", content: msg, ts: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) };
    setThreads(ts => ts.map(t => t.id === activeId ? { ...t, messages: [...t.messages, userMsg], preview: msg.slice(0, 50) + "…", time: "now" } : t));

    try {
      const history = [...(active?.messages || []), userMsg].map(m => ({ role: m.role, content: m.content }));
      const reply = await window.claude.complete({
        messages: [{ role: "user", content: COMPANION_SYSTEM + "\n\n---\n\n" + history.map(m => `${m.role === "user" ? "Advisor" : "Cadence"}: ${m.content}`).join("\n\n") + "\n\nCadence:" }]
      });
      const assistantMsg = { role: "assistant", content: reply, ts: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) };
      setThreads(ts => ts.map(t => t.id === activeId ? { ...t, messages: [...t.messages, assistantMsg], preview: reply.slice(0, 50) + "…" } : t));
    } catch {
      const errMsg = { role: "assistant", content: "I'm having trouble connecting right now. Try again in a moment.", ts: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) };
      setThreads(ts => ts.map(t => t.id === activeId ? { ...t, messages: [...t.messages, errMsg] } : t));
    }
    setLoading(false);
  };

  const createThread = () => {
    if (!newTitle.trim()) return;
    const id = "t" + Date.now();
    setThreads(ts => [{ id, title: newTitle, preview: "New conversation", time: "now", unread: false, messages: [] }, ...ts]);
    setActiveId(id);
    setNewTitle("");
    setNewThreadModal(false);
  };

  return (
    <div style={inboxStyles.root}>
      {/* Thread list */}
      <div style={inboxStyles.sidebar}>
        <div style={inboxStyles.sidebarHeader}>
          <span style={inboxStyles.sidebarTitle}>Threads</span>
          <button style={inboxStyles.newBtn} onClick={() => setNewThreadModal(true)}>+ New</button>
        </div>
        <div style={inboxStyles.threadList}>
          {threads.map(t => (
            <div key={t.id} style={{ ...inboxStyles.thread, ...(t.id === activeId ? inboxStyles.threadActive : {}) }} onClick={() => setActiveId(t.id)}>
              <div style={inboxStyles.threadTop}>
                <span style={inboxStyles.threadTitle}>{t.title}</span>
                <span style={inboxStyles.threadTime}>{t.time}</span>
              </div>
              <div style={inboxStyles.threadPreview}>{t.preview}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Chat panel */}
      <div style={inboxStyles.chat}>
        {active ? (
          <>
            <div style={inboxStyles.chatHeader}>
              <div>
                <div style={inboxStyles.chatTitle}>{active.title}</div>
                <div style={inboxStyles.chatSub}>Companion · GPT-4.1 · Grounded in your relationship graph</div>
              </div>
              <div style={inboxStyles.agentDot}>
                <div style={inboxStyles.agentDotDot} />
                <span style={inboxStyles.agentDotText}>Live</span>
              </div>
            </div>

            <div style={inboxStyles.messages}>
              {active.messages.length === 0 && (
                <div style={inboxStyles.emptyChat}>
                  <div style={inboxStyles.emptyChatIcon}>💬</div>
                  <div style={inboxStyles.emptyChatText}>Ask anything about your book of business</div>
                  <div style={inboxStyles.suggestions}>
                    {["How do I talk to a client about reducing equity exposure?", "What does my book look like today?", "Draft an outreach message for Grace Okafor"].map(s => (
                      <button key={s} style={inboxStyles.suggestion} onClick={() => { setInput(s); }}>{s}</button>
                    ))}
                  </div>
                </div>
              )}
              {active.messages.map((m, i) => (
                <div key={i} style={{ ...inboxStyles.msgRow, ...(m.role === "user" ? inboxStyles.msgRowUser : {}) }}>
                  {m.role === "assistant" && (
                    <div style={inboxStyles.assistantAvatar}>C</div>
                  )}
                  <div style={{ ...inboxStyles.bubble, ...(m.role === "user" ? inboxStyles.bubbleUser : inboxStyles.bubbleAssistant) }}>
                    <div style={inboxStyles.bubbleText}>{m.content}</div>
                    <div style={inboxStyles.bubbleTime}>{m.ts}</div>
                  </div>
                </div>
              ))}
              {loading && (
                <div style={inboxStyles.msgRow}>
                  <div style={inboxStyles.assistantAvatar}>C</div>
                  <div style={{ ...inboxStyles.bubble, ...inboxStyles.bubbleAssistant }}>
                    <div style={inboxStyles.typingDots}>
                      <span /><span /><span />
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <div style={inboxStyles.inputRow}>
              <input
                style={inboxStyles.input}
                placeholder="Ask about a client, log an interaction, or request research…"
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => e.key === "Enter" && !e.shiftKey && send()}
              />
              <button style={{ ...inboxStyles.sendBtn, opacity: (!input.trim() || loading) ? 0.5 : 1 }} onClick={send} disabled={!input.trim() || loading}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
              </button>
            </div>
          </>
        ) : (
          <div style={inboxStyles.emptyChat}>
            <div style={inboxStyles.emptyChatIcon}>💬</div>
            <div style={inboxStyles.emptyChatText}>Select a thread or create a new one to start chatting.</div>
          </div>
        )}
      </div>

      {/* New thread modal */}
      {newThreadModal && (
        <div style={inboxStyles.modalOverlay} onClick={() => setNewThreadModal(false)}>
          <div style={inboxStyles.modal} onClick={e => e.stopPropagation()}>
            <div style={inboxStyles.modalTitle}>New thread</div>
            <input style={inboxStyles.modalInput} placeholder="Thread title (e.g. 'Grace Okafor — university call')" value={newTitle} onChange={e => setNewTitle(e.target.value)} onKeyDown={e => e.key === "Enter" && createThread()} autoFocus />
            <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
              <button style={inboxStyles.modalBtn} onClick={createThread}>Create thread</button>
              <button style={inboxStyles.modalCancelBtn} onClick={() => setNewThreadModal(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const inboxStyles = {
  root: { display: "flex", height: "100%", background: "#F0F2F7" },
  sidebar: { width: 260, background: "#fff", borderRight: "1px solid #E5E7EB", display: "flex", flexDirection: "column", flexShrink: 0 },
  sidebarHeader: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "22px 18px 14px", borderBottom: "1px solid #F3F4F6" },
  sidebarTitle: { fontSize: 15, fontWeight: 700, color: "#0F1B3D" },
  newBtn: { padding: "5px 12px", background: "#F3F4F6", color: "#374151", border: "none", borderRadius: 7, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "'Plus Jakarta Sans',sans-serif" },
  threadList: { flex: 1, overflow: "auto" },
  thread: { padding: "14px 18px", borderBottom: "1px solid #F8F9FB", cursor: "pointer" },
  threadActive: { background: "#EFF6FF" },
  threadTop: { display: "flex", justifyContent: "space-between", marginBottom: 4 },
  threadTitle: { fontSize: 13, fontWeight: 700, color: "#111827", flex: 1, marginRight: 8 },
  threadTime: { fontSize: 11, color: "#9CA3AF", flexShrink: 0 },
  threadPreview: { fontSize: 12, color: "#6B7280", lineHeight: 1.4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" },
  chat: { flex: 1, display: "flex", flexDirection: "column", background: "#F8F9FB" },
  chatHeader: { padding: "18px 28px", background: "#fff", borderBottom: "1px solid #E5E7EB", display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0 },
  chatTitle: { fontSize: 15, fontWeight: 700, color: "#0F1B3D" },
  chatSub: { fontSize: 11, color: "#9CA3AF", marginTop: 2 },
  agentDot: { display: "flex", alignItems: "center", gap: 6 },
  agentDotDot: { width: 7, height: 7, borderRadius: "50%", background: "#22C55E" },
  agentDotText: { fontSize: 12, fontWeight: 600, color: "#16A34A" },
  messages: { flex: 1, overflow: "auto", padding: "24px 28px", display: "flex", flexDirection: "column", gap: 16 },
  emptyChat: { flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, padding: 40 },
  emptyChatIcon: { fontSize: 32 },
  emptyChatText: { fontSize: 14, color: "#9CA3AF", textAlign: "center" },
  suggestions: { display: "flex", flexDirection: "column", gap: 8, marginTop: 8, width: "100%", maxWidth: 440 },
  suggestion: { padding: "10px 16px", background: "#fff", border: "1.5px solid #E5E7EB", borderRadius: 10, fontSize: 13, color: "#374151", cursor: "pointer", textAlign: "left", fontFamily: "'Plus Jakarta Sans',sans-serif", fontWeight: 500 },
  msgRow: { display: "flex", gap: 12, alignItems: "flex-end" },
  msgRowUser: { flexDirection: "row-reverse" },
  assistantAvatar: { width: 32, height: 32, borderRadius: "50%", background: "#0D1B3E", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 800, flexShrink: 0 },
  bubble: { maxWidth: "68%", borderRadius: 16, padding: "12px 16px" },
  bubbleAssistant: { background: "#fff", borderBottomLeftRadius: 4, boxShadow: "0 1px 2px rgba(0,0,0,0.07)" },
  bubbleUser: { background: "#0D1B3E", borderBottomRightRadius: 4 },
  bubbleText: { fontSize: 14, lineHeight: 1.7, color: "inherit", whiteSpace: "pre-wrap" },
  bubbleTime: { fontSize: 10, color: "rgba(0,0,0,0.3)", marginTop: 6, textAlign: "right" },
  inputRow: { padding: "16px 24px", background: "#fff", borderTop: "1px solid #E5E7EB", display: "flex", gap: 12, alignItems: "center", flexShrink: 0 },
  input: { flex: 1, padding: "12px 16px", border: "1.5px solid #E5E7EB", borderRadius: 12, fontSize: 14, fontFamily: "'Plus Jakarta Sans',sans-serif", outline: "none", background: "#F8F9FB" },
  sendBtn: { width: 44, height: 44, borderRadius: 12, background: "#0D1B3E", color: "#fff", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 },
  typingDots: { display: "flex", gap: 4, padding: "4px 0" },
  modalOverlay: { position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 },
  modal: { background: "#fff", borderRadius: 16, padding: "28px 32px", width: 420, boxShadow: "0 20px 60px rgba(0,0,0,0.2)" },
  modalTitle: { fontSize: 16, fontWeight: 700, color: "#0F1B3D", marginBottom: 16 },
  modalInput: { width: "100%", padding: "11px 14px", border: "1.5px solid #E5E7EB", borderRadius: 8, fontSize: 14, fontFamily: "'Plus Jakarta Sans',sans-serif", outline: "none", boxSizing: "border-box" },
  modalBtn: { padding: "10px 20px", background: "#0D1B3E", color: "#fff", border: "none", borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: "'Plus Jakarta Sans',sans-serif" },
  modalCancelBtn: { padding: "10px 20px", background: "#F3F4F6", color: "#374151", border: "none", borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: "'Plus Jakarta Sans',sans-serif" },
};

// Add typing dot animation
const style = document.createElement("style");
style.textContent = `
  .typing-dots span { display:inline-block; width:7px; height:7px; border-radius:50%; background:#9CA3AF; animation: bounce 1.2s infinite; }
  .typing-dots span:nth-child(2) { animation-delay:0.2s; }
  .typing-dots span:nth-child(3) { animation-delay:0.4s; }
  @keyframes bounce { 0%,80%,100%{transform:translateY(0)} 40%{transform:translateY(-6px)} }
  [style*="typingDots"] span { display:inline-block; width:7px; height:7px; border-radius:50%; background:#9CA3AF; animation: bounce 1.2s infinite; margin: 0 2px; }
  [style*="typingDots"] span:nth-child(2) { animation-delay:0.2s; }
  [style*="typingDots"] span:nth-child(3) { animation-delay:0.4s; }
`;
document.head.appendChild(style);

Object.assign(window, { InboxPage, inboxStyles });
