// Cadence — Dashboard Page

const fmt = (n) => n >= 1000000 ? `$${(n/1000000).toFixed(1)}M` : `$${(n/1000).toFixed(0)}K`;
const fmtFull = (n) => `$${n.toLocaleString()}`;

const RiskDot = ({ risk, size = 8 }) => {
  const colors = { red: "#EF4444", amber: "#F59E0B", green: "#10B981" };
  return <span style={{ display: "inline-block", width: size, height: size, borderRadius: "50%", background: colors[risk], flexShrink: 0 }} />;
};

const RiskBadge = ({ risk }) => {
  const map = { red: ["#FEF2F2","#EF4444","High Risk"], amber: ["#FFFBEB","#D97706","Monitor"], green: ["#F0FDF4","#16A34A","Healthy"] };
  const [bg, color, label] = map[risk];
  return <span style={{ background: bg, color, fontSize: 11, fontWeight: 700, borderRadius: 6, padding: "3px 8px", letterSpacing: "0.3px" }}>{label}</span>;
};

// Donut chart — risk distribution
const DonutChart = ({ clients }) => {
  const red = clients.filter(c => c.risk === "red").length;
  const amber = clients.filter(c => c.risk === "amber").length;
  const green = clients.filter(c => c.risk === "green").length;
  const total = clients.length;
  const cx = 90, cy = 90, r = 68, strokeW = 22;
  const circumference = 2 * Math.PI * r;
  const segments = [
    { value: red, color: "#EF4444", label: "High Risk" },
    { value: amber, color: "#F59E0B", label: "Monitor" },
    { value: green, color: "#10B981", label: "Healthy" },
  ];
  let offset = 0;
  const arcs = segments.map(seg => {
    const frac = seg.value / total;
    const dash = frac * circumference;
    const arc = { ...seg, dasharray: `${dash - 2} ${circumference - dash + 2}`, offset: circumference - offset };
    offset += dash;
    return arc;
  });

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
      <svg width="180" height="180" viewBox="0 0 180 180">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#F3F4F6" strokeWidth={strokeW} />
        {arcs.map((arc, i) => (
          <circle key={i} cx={cx} cy={cy} r={r} fill="none" stroke={arc.color} strokeWidth={strokeW}
            strokeDasharray={arc.dasharray} strokeDashoffset={arc.offset}
            strokeLinecap="butt" style={{ transform: "rotate(-90deg)", transformOrigin: "90px 90px" }} />
        ))}
        <text x={cx} y={cy - 8} textAnchor="middle" fill="#0F1B3D" fontSize="28" fontWeight="700" fontFamily="Plus Jakarta Sans">{total}</text>
        <text x={cx} y={cy + 14} textAnchor="middle" fill="#9CA3AF" fontSize="11" fontFamily="Plus Jakarta Sans">clients</text>
      </svg>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {segments.map(seg => (
          <div key={seg.label} style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 10, height: 10, borderRadius: "50%", background: seg.color, flexShrink: 0 }} />
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#374151" }}>{seg.value} <span style={{ color: "#9CA3AF", fontWeight: 400 }}>{seg.label}</span></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// AUM trend sparkline
const AumTrend = () => {
  const months = ["Oct","Nov","Dec","Jan","Feb","Mar","Apr"];
  const values = [15.2, 16.1, 16.8, 17.4, 18.2, 19.1, 19.81];
  const max = 21, min = 14, w = 340, h = 90;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h - ((v - min) / (max - min)) * h;
    return [x, y];
  });
  const pathD = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0]},${p[1]}`).join(" ");
  const areaD = `${pathD} L${w},${h} L0,${h} Z`;

  return (
    <div>
      <svg width={w} height={h + 24} style={{ overflow: "visible" }}>
        <defs>
          <linearGradient id="aumGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563EB" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={areaD} fill="url(#aumGrad)" />
        <path d={pathD} fill="none" stroke="#2563EB" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {pts.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i === pts.length - 1 ? 5 : 3} fill={i === pts.length - 1 ? "#2563EB" : "#fff"} stroke="#2563EB" strokeWidth={i === pts.length - 1 ? 0 : 2} />
        ))}
        {months.map((m, i) => {
          const x = (i / (months.length - 1)) * w;
          return <text key={m} x={x} y={h + 20} textAnchor="middle" fontSize="11" fill="#9CA3AF" fontFamily="Plus Jakarta Sans">{m}</text>;
        })}
      </svg>
    </div>
  );
};

const StatCard = ({ label, value, sub, accent, icon }) => (
  <div style={dashStyles.statCard}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: "#6B7280", letterSpacing: "0.3px", textTransform: "uppercase" }}>{label}</div>
      {icon && <div style={{ color: accent || "#2563EB", opacity: 0.7 }}>{icon}</div>}
    </div>
    <div style={{ fontSize: 30, fontWeight: 700, color: accent || "#0F1B3D", letterSpacing: "-0.5px", margin: "10px 0 4px" }}>{value}</div>
    {sub && <div style={{ fontSize: 12, color: "#9CA3AF" }}>{sub}</div>}
  </div>
);

const BriefItem = ({ type, item, onClientClick }) => {
  const icons = { one_action: "🔴", radar: "🟡", flag: "🚩" };
  const labels = { one_action: "URGENT", radar: "RADAR", flag: "FLAG" };
  const labelColors = { one_action: "#EF4444", radar: "#D97706", flag: "#7C3AED" };
  const labelBg = { one_action: "#FEF2F2", radar: "#FFFBEB", flag: "#F5F3FF" };

  return (
    <div style={dashStyles.briefItem}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <span style={{ background: labelBg[type], color: labelColors[type], fontSize: 10, fontWeight: 800, letterSpacing: "0.8px", borderRadius: 5, padding: "3px 7px" }}>{labels[type]}</span>
        <button style={dashStyles.briefClientBtn} onClick={() => onClientClick(item.clientId)}>
          {item.client} · {item.aum}
        </button>
      </div>
      <p style={dashStyles.briefMsg}>{item.message}</p>
    </div>
  );
};

const DashboardPage = ({ onNav, onClientClick }) => {
  const clients = window.CLIENTS;
  const brief = window.MORNING_BRIEF;
  const advisor = window.ADVISOR;

  const redClients = clients.filter(c => c.risk === "red");
  const riskAUM = redClients.reduce((s, c) => s + c.aum, 0);
  const annualRisk = Math.round(riskAUM * 0.009);
  const openCommitments = clients.reduce((s, c) => s + c.openItems, 0);

  const topClients = [...clients].sort((a, b) => {
    const riskOrder = { red: 0, amber: 1, green: 2 };
    return riskOrder[a.risk] - riskOrder[b.risk] || b.aum - a.aum;
  }).slice(0, 6);

  return (
    <div style={dashStyles.root}>
      <TopBar
        title={`Good morning, ${advisor.name.split(" ")[0]}.`}
        subtitle={brief.date}
        actions={
          <button style={dashStyles.voiceBtn}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
            Log voice note
          </button>
        }
      />

      {/* Stat Cards */}
      <div style={dashStyles.statsRow}>
        <StatCard label="Total AUM" value={fmt(advisor.aum_total)} sub={`Across ${advisor.clients_total} clients`}
          icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>} />
        <StatCard label="Revenue at Risk" value={fmt(riskAUM)} sub={`~$${(annualRisk/1000).toFixed(0)}K annual fees at risk`} accent="#EF4444"
          icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>} />
        <StatCard label="Open Commitments" value={openCommitments} sub={`${clients.filter(c=>c.commitments.some(x=>x.status==="overdue")).length} overdue`} accent="#D97706"
          icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>} />
        <StatCard label="High Risk Clients" value={redClients.length} sub={`${clients.filter(c=>c.risk==="amber").length} need monitoring`} accent="#7C3AED"
          icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>} />
      </div>

      {/* Row 2: Brief + Charts */}
      <div style={dashStyles.row2}>
        {/* Morning Brief */}
        <div style={{ ...dashStyles.card, flex: 1.3 }}>
          <div style={dashStyles.cardHeader}>
            <div>
              <div style={dashStyles.cardTitle}>Today's Brief</div>
              <div style={dashStyles.cardSub}>3 items requiring your attention</div>
            </div>
            <button style={dashStyles.viewAllBtn} onClick={() => onNav("brief")}>View full brief →</button>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
            <BriefItem type="one_action" item={brief.one_action} onClientClick={onClientClick} />
            <BriefItem type="radar" item={brief.radar} onClientClick={onClientClick} />
            <BriefItem type="flag" item={brief.flag} onClientClick={onClientClick} />
          </div>
        </div>

        {/* Risk Distribution */}
        <div style={{ ...dashStyles.card, flex: 0.8 }}>
          <div style={dashStyles.cardHeader}>
            <div>
              <div style={dashStyles.cardTitle}>Book Health</div>
              <div style={dashStyles.cardSub}>Risk distribution by client count</div>
            </div>
          </div>
          <DonutChart clients={clients} />
          <div style={dashStyles.aumSummary}>
            <div style={dashStyles.aumRow}><span style={{ color: "#EF4444", fontWeight: 600 }}>High Risk</span><span style={{ fontWeight: 700 }}>{fmt(clients.filter(c=>c.risk==="red").reduce((s,c)=>s+c.aum,0))}</span></div>
            <div style={dashStyles.aumRow}><span style={{ color: "#D97706", fontWeight: 600 }}>Monitor</span><span style={{ fontWeight: 700 }}>{fmt(clients.filter(c=>c.risk==="amber").reduce((s,c)=>s+c.aum,0))}</span></div>
            <div style={dashStyles.aumRow}><span style={{ color: "#10B981", fontWeight: 600 }}>Healthy</span><span style={{ fontWeight: 700 }}>{fmt(clients.filter(c=>c.risk==="green").reduce((s,c)=>s+c.aum,0))}</span></div>
          </div>
        </div>
      </div>

      {/* Row 3: AUM Trend + Priority Clients */}
      <div style={dashStyles.row3}>
        <div style={{ ...dashStyles.card, flex: 1 }}>
          <div style={dashStyles.cardHeader}>
            <div>
              <div style={dashStyles.cardTitle}>AUM Growth</div>
              <div style={dashStyles.cardSub}>Oct 2025 – Apr 2026</div>
            </div>
            <div style={{ fontSize: 20, fontWeight: 700, color: "#10B981" }}>↑ 30.3%</div>
          </div>
          <AumTrend />
        </div>

        <div style={{ ...dashStyles.card, flex: 1.4 }}>
          <div style={dashStyles.cardHeader}>
            <div>
              <div style={dashStyles.cardTitle}>Priority Clients</div>
              <div style={dashStyles.cardSub}>Sorted by revenue risk</div>
            </div>
            <button style={dashStyles.viewAllBtn} onClick={() => onNav("book")}>View all →</button>
          </div>
          <table style={dashStyles.table}>
            <thead>
              <tr>
                {["Client","AUM","Status","Last Contact",""].map(h => (
                  <th key={h} style={dashStyles.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {topClients.map(c => (
                <tr key={c.id} style={dashStyles.tr} onClick={() => onClientClick(c.id)}>
                  <td style={dashStyles.td}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <div style={{ ...dashStyles.clientAvatar, background: c.risk === "red" ? "#FEF2F2" : c.risk === "amber" ? "#FFFBEB" : "#F0FDF4", color: c.risk === "red" ? "#EF4444" : c.risk === "amber" ? "#D97706" : "#16A34A" }}>{c.initials}</div>
                      <span style={{ fontWeight: 600, color: "#111827", fontSize: 14 }}>{c.name}</span>
                    </div>
                  </td>
                  <td style={{ ...dashStyles.td, fontWeight: 700, color: "#0F1B3D" }}>{fmt(c.aum)}</td>
                  <td style={dashStyles.td}><RiskBadge risk={c.risk} /></td>
                  <td style={{ ...dashStyles.td, color: c.lastContact > 60 ? "#EF4444" : "#6B7280" }}>{c.lastContact}d ago</td>
                  <td style={dashStyles.td}>
                    {c.openItems > 0 && <span style={{ background: "#FEF3C7", color: "#D97706", fontSize: 11, fontWeight: 700, borderRadius: 5, padding: "2px 7px" }}>{c.openItems} open</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const dashStyles = {
  root: { padding: "0 32px 40px", minHeight: "100%", boxSizing: "border-box" },
  statsRow: { display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 16, marginBottom: 20 },
  statCard: { background: "#fff", borderRadius: 14, padding: "20px 22px", boxShadow: "0 1px 2px rgba(0,0,0,0.06)" },
  row2: { display: "flex", gap: 16, marginBottom: 20 },
  row3: { display: "flex", gap: 16 },
  card: { background: "#fff", borderRadius: 14, padding: "22px 24px", boxShadow: "0 1px 2px rgba(0,0,0,0.06)" },
  cardHeader: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 },
  cardTitle: { fontSize: 15, fontWeight: 700, color: "#0F1B3D", letterSpacing: "-0.2px" },
  cardSub: { fontSize: 12, color: "#9CA3AF", marginTop: 2 },
  viewAllBtn: { fontSize: 12, fontWeight: 600, color: "#2563EB", background: "transparent", border: "none", cursor: "pointer", fontFamily: "'Plus Jakarta Sans', sans-serif" },
  briefItem: { padding: "16px 0", borderBottom: "1px solid #F3F4F6" },
  briefClientBtn: { background: "transparent", border: "none", color: "#2563EB", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "'Plus Jakarta Sans', sans-serif", padding: 0 },
  briefMsg: { fontSize: 13, color: "#374151", lineHeight: 1.6, margin: 0 },
  voiceBtn: { display: "flex", alignItems: "center", gap: 7, padding: "9px 16px", background: "#0D1B3E", color: "#fff", border: "none", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "'Plus Jakarta Sans', sans-serif" },
  aumSummary: { marginTop: 20, display: "flex", flexDirection: "column", gap: 8, borderTop: "1px solid #F3F4F6", paddingTop: 16 },
  aumRow: { display: "flex", justifyContent: "space-between", fontSize: 13 },
  table: { width: "100%", borderCollapse: "collapse" },
  th: { textAlign: "left", fontSize: 11, fontWeight: 700, color: "#9CA3AF", letterSpacing: "0.5px", textTransform: "uppercase", padding: "0 0 10px", borderBottom: "1px solid #F3F4F6" },
  td: { padding: "13px 0", borderBottom: "1px solid #F8F9FB", fontSize: 13, color: "#374151", verticalAlign: "middle" },
  tr: { cursor: "pointer" },
  clientAvatar: { width: 30, height: 30, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700 },
};

Object.assign(window, { DashboardPage, RiskDot, RiskBadge, fmt, dashStyles });
