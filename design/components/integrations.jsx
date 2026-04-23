// Cadence — Integrations Page

const IntegrationsPage = () => {
  const integrations = window.INTEGRATIONS;
  const [connected, setConnected] = React.useState({ gcal: true, telegram: true });
  const [search, setSearch] = React.useState("");
  const [activeCategory, setActiveCategory] = React.useState("All");

  const allCategories = ["All", ...integrations.map(g => g.category)];
  const totalConnected = Object.values(connected).filter(Boolean).length;

  const toggle = (id) => setConnected(c => ({ ...c, [id]: !c[id] }));

  const filtered = integrations
    .map(group => ({
      ...group,
      items: group.items.filter(item =>
        item.name.toLowerCase().includes(search.toLowerCase()) ||
        item.desc.toLowerCase().includes(search.toLowerCase())
      )
    }))
    .filter(group =>
      (activeCategory === "All" || group.category === activeCategory) &&
      group.items.length > 0
    );

  const LogoBox = ({ logo, color }) => (
    <div style={{ width: 44, height: 44, borderRadius: 12, background: color || "#EFF6FF", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 800, color: "#2563EB", flexShrink: 0, fontFamily: "monospace" }}>
      {logo}
    </div>
  );

  const logoColors = {
    RT: "#FEF2F2", WB: "#F0FDF4", SF: "#EFF6FF", PF: "#F5F3FF",
    GC: "#FEF2F2", OL: "#EFF6FF", ZM: "#EFF6FF", TE: "#F5F3FF",
    TG: "#EFF6FF", WA: "#F0FDF4", SL: "#FFF7ED",
    CS: "#EFF6FF", FI: "#FEF2F2", OR: "#F0FDF4", RZ: "#FFF7ED",
    GM: "#FEF2F2", GD: "#FFFBEB", DS: "#F5F3FF",
    CL: "#F5F3FF", AV: "#F0FDF4",
  };

  return (
    <div style={intStyles.root}>
      <TopBar
        title="Integrations"
        subtitle={`${totalConnected} connected · Sync your tools with Cadence`}
      />

      {/* Connected summary */}
      <div style={intStyles.connectedBar}>
        <div style={intStyles.connectedItem}>
          <div style={intStyles.connectedDot} />
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#0F1B3D" }}>Telegram</div>
            <div style={{ fontSize: 11, color: "#22C55E", fontWeight: 600 }}>Active · Voice notes & daily brief</div>
          </div>
        </div>
        <div style={intStyles.connectedItem}>
          <div style={intStyles.connectedDot} />
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#0F1B3D" }}>Google Calendar</div>
            <div style={{ fontSize: 11, color: "#22C55E", fontWeight: 600 }}>Active · Meeting detection & prompts</div>
          </div>
        </div>
        <div style={{ ...intStyles.connectedItem, background: "#FFFBEB", border: "1px solid #FDE68A" }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#D97706" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#0F1B3D" }}>CRM not connected</div>
            <div style={{ fontSize: 11, color: "#D97706", fontWeight: 600 }}>Connect Redtail or Wealthbox to sync clients</div>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div style={intStyles.controls}>
        <div style={{ position: "relative", flex: 1, maxWidth: 340 }}>
          <svg style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "#9CA3AF" }} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input style={intStyles.search} placeholder="Search integrations…" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {allCategories.map(cat => (
            <button key={cat} style={{ ...intStyles.catBtn, ...(activeCategory === cat ? intStyles.catBtnActive : {}) }} onClick={() => setActiveCategory(cat)}>
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Integration groups */}
      <div style={intStyles.groups}>
        {filtered.map(group => (
          <div key={group.category} style={intStyles.group}>
            <div style={intStyles.groupTitle}>{group.category}</div>
            <div style={intStyles.grid}>
              {group.items.map(item => {
                const isConnected = connected[item.id];
                return (
                  <div key={item.id} style={{ ...intStyles.card, ...(isConnected ? intStyles.cardConnected : {}) }}>
                    <div style={intStyles.cardTop}>
                      <LogoBox logo={item.logo} color={logoColors[item.logo]} />
                      <div style={{ flex: 1 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>{item.name}</span>
                          {item.popular && !item.badge && <span style={{ fontSize: 10, fontWeight: 700, background: "#EFF6FF", color: "#2563EB", borderRadius: 4, padding: "2px 6px" }}>Popular</span>}
                          {item.badge && <span style={{ fontSize: 10, fontWeight: 700, background: "#F3F4F6", color: "#6B7280", borderRadius: 4, padding: "2px 6px" }}>{item.badge}</span>}
                        </div>
                        <div style={{ fontSize: 12, color: "#6B7280", marginTop: 3, lineHeight: 1.5 }}>{item.desc}</div>
                      </div>
                    </div>
                    <div style={intStyles.cardBottom}>
                      {isConnected && (
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <div style={{ width: 7, height: 7, borderRadius: "50%", background: "#22C55E" }} />
                          <span style={{ fontSize: 12, color: "#16A34A", fontWeight: 600 }}>Connected</span>
                        </div>
                      )}
                      {!isConnected && !item.badge && <div />}
                      {item.badge && !isConnected && <div />}
                      {!item.badge ? (
                        <button
                          style={isConnected ? intStyles.disconnectBtn : intStyles.connectBtn}
                          onClick={() => toggle(item.id)}
                        >
                          {isConnected ? "Disconnect" : "Connect"}
                        </button>
                      ) : (
                        <button style={intStyles.comingSoonBtn} disabled>{item.badge}</button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const intStyles = {
  root: { minHeight: "100%", boxSizing: "border-box" },
  connectedBar: { display: "flex", gap: 12, padding: "0 32px", marginBottom: 24 },
  connectedItem: { display: "flex", alignItems: "center", gap: 12, background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: 12, padding: "12px 18px", flex: 1 },
  connectedDot: { width: 10, height: 10, borderRadius: "50%", background: "#22C55E", flexShrink: 0 },
  controls: { display: "flex", alignItems: "center", gap: 16, padding: "0 32px", marginBottom: 28, flexWrap: "wrap" },
  search: { width: "100%", padding: "9px 12px 9px 34px", border: "1.5px solid #E5E7EB", borderRadius: 8, fontSize: 13, fontFamily: "'Plus Jakarta Sans',sans-serif", outline: "none", background: "#fff", boxSizing: "border-box" },
  catBtn: { padding: "7px 14px", border: "1.5px solid #E5E7EB", borderRadius: 7, background: "#fff", fontSize: 12, fontWeight: 600, color: "#6B7280", cursor: "pointer", fontFamily: "'Plus Jakarta Sans',sans-serif", whiteSpace: "nowrap" },
  catBtnActive: { background: "#0D1B3E", color: "#fff", border: "1.5px solid #0D1B3E" },
  groups: { padding: "0 32px 40px", display: "flex", flexDirection: "column", gap: 32 },
  group: {},
  groupTitle: { fontSize: 13, fontWeight: 700, color: "#9CA3AF", letterSpacing: "0.5px", textTransform: "uppercase", marginBottom: 12 },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 12 },
  card: { background: "#fff", borderRadius: 12, padding: "18px 20px", boxShadow: "0 1px 2px rgba(0,0,0,0.06)", border: "1.5px solid transparent", display: "flex", flexDirection: "column", gap: 14 },
  cardConnected: { border: "1.5px solid #BBF7D0", background: "#FAFFFE" },
  cardTop: { display: "flex", gap: 14, alignItems: "flex-start" },
  cardBottom: { display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 4 },
  connectBtn: { padding: "7px 16px", background: "#2563EB", color: "#fff", border: "none", borderRadius: 7, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "'Plus Jakarta Sans',sans-serif" },
  disconnectBtn: { padding: "7px 16px", background: "#F3F4F6", color: "#6B7280", border: "none", borderRadius: 7, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "'Plus Jakarta Sans',sans-serif" },
  comingSoonBtn: { padding: "7px 14px", background: "#F3F4F6", color: "#9CA3AF", border: "none", borderRadius: 7, fontSize: 12, fontWeight: 600, cursor: "not-allowed", fontFamily: "'Plus Jakarta Sans',sans-serif" },
};

Object.assign(window, { IntegrationsPage, intStyles });
