// Cadence — Commitments Page

const CommitmentsPage = ({ onClientClick }) => {
  const allCommitments = window.CLIENTS.flatMap(c =>
    c.commitments.map(cm => ({ ...cm, clientId: c.id, clientName: c.name, clientInitials: c.initials, clientRisk: c.risk, clientAUM: c.aum }))
  );

  const [commitments, setCommitments] = React.useState([
    ...allCommitments,
    { id: "cm_demo1", title: "Present business sale reinvestment strategy to Folake", clientId: "c1", clientName: "Folake Bello", clientInitials: "FB", clientRisk: "green", clientAUM: 3200000, due: 5, status: "pending" },
  ]);
  const [newTitle, setNewTitle] = React.useState("");
  const [newDate, setNewDate] = React.useState("");
  const [newClient, setNewClient] = React.useState("");
  const [saved, setSaved] = React.useState(false);
  const [filter, setFilter] = React.useState("all");

  const brief = window.MORNING_BRIEF;

  const addCommitment = () => {
    if (!newTitle.trim()) return;
    const client = window.CLIENTS.find(c => c.id === newClient);
    const daysUntil = newDate ? Math.round((new Date(newDate) - new Date()) / 86400000) : null;
    const newCm = {
      id: "cm_" + Date.now(),
      title: newTitle,
      clientId: newClient || null,
      clientName: client?.name || "General",
      clientInitials: client?.initials || "—",
      clientRisk: client?.risk || "green",
      clientAUM: client?.aum || 0,
      due: daysUntil,
      status: daysUntil !== null && daysUntil < 0 ? "overdue" : "pending",
    };
    setCommitments(c => [...c, newCm]);
    setNewTitle(""); setNewDate(""); setNewClient("");
    setSaved(true); setTimeout(() => setSaved(false), 2000);
  };

  const markDone = (id) => setCommitments(cs => cs.map(c => c.id === id ? { ...c, status: "completed" } : c));

  const filtered = commitments.filter(c => {
    if (filter === "overdue") return c.status === "overdue";
    if (filter === "pending") return c.status === "pending";
    if (filter === "done") return c.status === "completed";
    return true;
  });

  const overdue = commitments.filter(c => c.status === "overdue");
  const pending = commitments.filter(c => c.status === "pending");
  const done = commitments.filter(c => c.status === "completed");

  return (
    <div style={cmStyles.root}>
      <TopBar
        title="Commitments"
        subtitle={`${overdue.length} overdue · ${pending.length} pending · ${done.length} completed`}
      />

      <div style={cmStyles.body}>
        {/* Today's brief card */}
        <div style={cmStyles.briefCard}>
          <div style={cmStyles.briefCardHeader}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#0F1B3D" }}>Today's brief</div>
              <div style={{ fontSize: 12, color: "#6B7280", marginTop: 2 }}>{brief.date}</div>
            </div>
            <div style={{ fontSize: 20 }}>☀️</div>
          </div>
          <div style={cmStyles.briefItems}>
            {[
              { label: "URGENT", color: "#EF4444", bg: "#FEF2F2", text: `${brief.one_action.client} — ${brief.one_action.message.split(".")[0]}.` },
              { label: "RADAR", color: "#D97706", bg: "#FFFBEB", text: `${brief.radar.client} — ${brief.radar.message.split(".")[0]}.` },
              { label: "FLAG", color: "#7C3AED", bg: "#F5F3FF", text: `${brief.flag.client} — ${brief.flag.message.split(".")[0]}.` },
            ].map(item => (
              <div key={item.label} style={cmStyles.briefLine}>
                <span style={{ background: item.bg, color: item.color, fontSize: 10, fontWeight: 800, borderRadius: 4, padding: "2px 6px", letterSpacing: "0.5px", flexShrink: 0 }}>{item.label}</span>
                <span style={{ fontSize: 13, color: "#374151" }}>{item.text}</span>
              </div>
            ))}
          </div>
        </div>

        <div style={cmStyles.cols}>
          {/* Left — commitments list */}
          <div style={{ flex: 1.4 }}>
            {/* Summary chips */}
            <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
              {[
                { key: "all", label: "All", count: commitments.length, color: "#6B7280", bg: "#F3F4F6" },
                { key: "overdue", label: "Overdue", count: overdue.length, color: "#EF4444", bg: "#FEF2F2" },
                { key: "pending", label: "Pending", count: pending.length, color: "#D97706", bg: "#FFFBEB" },
                { key: "done", label: "Done", count: done.length, color: "#16A34A", bg: "#F0FDF4" },
              ].map(f => (
                <button key={f.key} onClick={() => setFilter(f.key)}
                  style={{ padding: "7px 14px", borderRadius: 8, border: "none", cursor: "pointer", background: filter === f.key ? f.color : f.bg, color: filter === f.key ? "#fff" : f.color, fontSize: 12, fontWeight: 700, fontFamily: "'Plus Jakarta Sans',sans-serif", display: "flex", alignItems: "center", gap: 6 }}>
                  {f.label} <span style={{ opacity: 0.8 }}>{f.count}</span>
                </button>
              ))}
            </div>

            <div style={cmStyles.list}>
              {filtered.length === 0 && (
                <div style={{ padding: "32px 24px", textAlign: "center", color: "#9CA3AF", fontSize: 14 }}>No commitments in this category.</div>
              )}
              {filtered.map(cm => (
                <div key={cm.id} style={{ ...cmStyles.cmRow, opacity: cm.status === "completed" ? 0.55 : 1 }}>
                  <div style={cmStyles.cmLeft}>
                    <div style={{ width: 36, height: 36, borderRadius: 9, background: cm.clientRisk === "red" ? "#FEF2F2" : cm.clientRisk === "amber" ? "#FFFBEB" : "#F0FDF4", color: cm.clientRisk === "red" ? "#EF4444" : cm.clientRisk === "amber" ? "#D97706" : "#16A34A", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 800, flexShrink: 0 }}>
                      {cm.clientInitials}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: cm.status === "completed" ? "#9CA3AF" : "#111827", textDecoration: cm.status === "completed" ? "line-through" : "none" }}>{cm.title}</div>
                      <button style={{ background: "none", border: "none", padding: 0, fontSize: 12, color: "#2563EB", cursor: "pointer", fontFamily: "'Plus Jakarta Sans',sans-serif", fontWeight: 500, marginTop: 2 }} onClick={() => onClientClick(cm.clientId)}>
                        {cm.clientName} {cm.clientAUM > 0 ? `· ${fmt(cm.clientAUM)}` : ""}
                      </button>
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    {cm.status !== "completed" && cm.due !== null && (
                      <span style={{ background: cm.status === "overdue" ? "#FEF2F2" : "#FFFBEB", color: cm.status === "overdue" ? "#EF4444" : "#D97706", fontSize: 11, fontWeight: 700, borderRadius: 6, padding: "4px 10px" }}>
                        {cm.status === "overdue" ? `${Math.abs(cm.due)}d overdue` : `Due in ${cm.due}d`}
                      </span>
                    )}
                    {cm.status === "completed" && <span style={{ background: "#F0FDF4", color: "#16A34A", fontSize: 11, fontWeight: 700, borderRadius: 6, padding: "4px 10px" }}>Done</span>}
                    {cm.status !== "completed" && (
                      <button onClick={() => markDone(cm.id)} style={{ padding: "6px 12px", background: "#F3F4F6", color: "#374151", border: "none", borderRadius: 7, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "'Plus Jakarta Sans',sans-serif" }}>
                        Mark done
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right — add form */}
          <div style={{ flex: 0.7 }}>
            <div style={cmStyles.addCard}>
              <div style={cmStyles.addTitle}>Add commitment</div>
              <label style={cmStyles.label}>What did you commit to?</label>
              <input style={cmStyles.input} placeholder="e.g. Send infrastructure bond analysis" value={newTitle} onChange={e => setNewTitle(e.target.value)} onKeyDown={e => e.key === "Enter" && addCommitment()} />
              <label style={cmStyles.label}>Client (optional)</label>
              <select style={cmStyles.input} value={newClient} onChange={e => setNewClient(e.target.value)}>
                <option value="">Select client</option>
                {window.CLIENTS.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <label style={cmStyles.label}>Due date (optional)</label>
              <input style={cmStyles.input} type="date" value={newDate} onChange={e => setNewDate(e.target.value)} />
              <button style={{ ...cmStyles.saveBtn, background: saved ? "#10B981" : "#0D1B3E" }} onClick={addCommitment}>
                {saved ? "✓ Saved" : "Add commitment"}
              </button>
            </div>

            <div style={{ ...cmStyles.addCard, marginTop: 16, background: "#FFFBEB", border: "1px solid #FDE68A" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#92400E", marginBottom: 8 }}>Revenue at risk</div>
              <div style={{ fontSize: 13, color: "#78350F", lineHeight: 1.7 }}>
                <b style={{ color: "#EF4444" }}>$4.23M</b> in overdue commitments across {overdue.length} clients.<br />
                Fulfil these this week to protect <b>~$38K</b> in annual fees.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const cmStyles = {
  root: { minHeight: "100%", boxSizing: "border-box" },
  body: { padding: "0 32px 40px" },
  briefCard: { background: "#0D1B3E", borderRadius: 14, padding: "20px 24px", marginBottom: 24 },
  briefCardHeader: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 },
  briefItems: { display: "flex", flexDirection: "column", gap: 8 },
  briefLine: { display: "flex", alignItems: "flex-start", gap: 10 },
  cols: { display: "flex", gap: 20 },
  list: { background: "#fff", borderRadius: 14, boxShadow: "0 1px 2px rgba(0,0,0,0.06)", overflow: "hidden" },
  cmRow: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px", borderBottom: "1px solid #F8F9FB", gap: 12 },
  cmLeft: { display: "flex", alignItems: "center", gap: 14, flex: 1, minWidth: 0 },
  addCard: { background: "#fff", borderRadius: 14, padding: "22px 24px", boxShadow: "0 1px 2px rgba(0,0,0,0.06)" },
  addTitle: { fontSize: 15, fontWeight: 700, color: "#0F1B3D", marginBottom: 18 },
  label: { display: "block", fontSize: 11, fontWeight: 700, color: "#9CA3AF", textTransform: "uppercase", letterSpacing: "0.4px", marginBottom: 6 },
  input: { display: "block", width: "100%", padding: "10px 14px", border: "1.5px solid #E5E7EB", borderRadius: 8, fontSize: 13, fontFamily: "'Plus Jakarta Sans',sans-serif", outline: "none", marginBottom: 14, boxSizing: "border-box", background: "#fff", color: "#111827" },
  saveBtn: { width: "100%", padding: "11px", color: "#fff", border: "none", borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: "'Plus Jakarta Sans',sans-serif", transition: "background 0.2s" },
};

Object.assign(window, { CommitmentsPage, cmStyles });
