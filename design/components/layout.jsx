// Cadence — App Shell v2: updated nav

const NAV_ITEMS = [
  { id: "dashboard", label: "Home", icon: () => (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
  )},
  { id: "inbox", label: "Inbox", icon: () => (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
  )},
  { id: "book", label: "People", icon: () => (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
  )},
  { id: "commitments", label: "Commitments", icon: () => (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
  )},
  { id: "brief", label: "Morning Brief", icon: () => (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
  )},
  { id: "integrations", label: "Integrations", icon: () => (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="5" r="2"/><circle cx="9" cy="19" r="2"/><circle cx="20" cy="12" r="2"/><path d="M9 7v5h11"/><path d="M9 17v-3"/></svg>
  )},
  { id: "settings", label: "Settings", icon: () => (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
  )},
];

const AppShell = ({ page, onNav, onLogout, children }) => {
  const advisor = window.ADVISOR;
  const overdueCount = window.CLIENTS.reduce((s,c) => s + c.commitments.filter(cm=>cm.status==="overdue").length, 0);

  return (
    <div style={shellStyles.root}>
      <aside style={shellStyles.sidebar}>
        <div style={shellStyles.sidebarTop}>
          <div style={shellStyles.brandRow}>
            <div style={shellStyles.brandMark}>C</div>
            <span style={shellStyles.brandName}>Cadence</span>
          </div>
          <nav style={shellStyles.nav}>
            {NAV_ITEMS.map(item => {
              const isActive = page === item.id;
              const badge = item.id === "brief" ? 3 : item.id === "commitments" ? overdueCount : null;
              return (
                <button key={item.id} style={{ ...shellStyles.navItem, ...(isActive ? shellStyles.navItemActive : {}) }} onClick={() => onNav(item.id)}>
                  <span style={{ ...shellStyles.navIcon, ...(isActive ? shellStyles.navIconActive : {}) }}>
                    <item.icon />
                  </span>
                  <span style={shellStyles.navLabel}>{item.label}</span>
                  {badge > 0 && <span style={shellStyles.navBadge}>{badge}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        <div style={shellStyles.sidebarBottom}>
          <div style={shellStyles.telegramBadge}>
            <div style={shellStyles.telegramDot} />
            <span style={shellStyles.telegramText}>Telegram connected</span>
          </div>
          <div style={shellStyles.userRow}>
            <div style={shellStyles.userAvatar}>{advisor.initials}</div>
            <div style={shellStyles.userInfo}>
              <div style={shellStyles.userName}>{advisor.name}</div>
              <div style={shellStyles.userFirm}>{advisor.firm}</div>
            </div>
            <button style={shellStyles.logoutBtn} onClick={onLogout} title="Sign out">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
            </button>
          </div>
        </div>
      </aside>

      <main style={shellStyles.main}>{children}</main>
    </div>
  );
};

const TopBar = ({ title, subtitle, actions }) => (
  <div style={shellStyles.topBar}>
    <div>
      <h1 style={shellStyles.pageTitle}>{title}</h1>
      {subtitle && <p style={shellStyles.pageSubtitle}>{subtitle}</p>}
    </div>
    {actions && <div style={shellStyles.topBarActions}>{actions}</div>}
  </div>
);

const shellStyles = {
  root: { display:"flex", height:"100vh", fontFamily:"'Plus Jakarta Sans',sans-serif", background:"#F0F2F7", overflow:"hidden" },
  sidebar: { width:232, background:"#0D1B3E", display:"flex", flexDirection:"column", justifyContent:"space-between", flexShrink:0 },
  sidebarTop: { padding:"24px 14px 0" },
  brandRow: { display:"flex", alignItems:"center", gap:10, paddingLeft:8, marginBottom:32 },
  brandMark: { width:30, height:30, borderRadius:8, background:"#2563EB", color:"#fff", display:"flex", alignItems:"center", justifyContent:"center", fontWeight:800, fontSize:15 },
  brandName: { color:"#fff", fontSize:17, fontWeight:700, letterSpacing:"-0.3px" },
  nav: { display:"flex", flexDirection:"column", gap:1 },
  navItem: { display:"flex", alignItems:"center", gap:10, padding:"9px 12px", borderRadius:8, border:"none", background:"transparent", color:"rgba(255,255,255,0.5)", cursor:"pointer", fontSize:13, fontWeight:500, fontFamily:"'Plus Jakarta Sans',sans-serif", width:"100%", textAlign:"left", position:"relative", transition:"all 0.12s" },
  navItemActive: { background:"rgba(37,99,235,0.22)", color:"#fff" },
  navIcon: { opacity:0.6, flexShrink:0 },
  navIconActive: { opacity:1 },
  navLabel: { flex:1 },
  navBadge: { background:"#EF4444", color:"#fff", fontSize:10, fontWeight:700, borderRadius:10, padding:"1px 6px" },
  sidebarBottom: { padding:"14px" },
  telegramBadge: { display:"flex", alignItems:"center", gap:8, padding:"7px 12px", background:"rgba(34,197,94,0.1)", borderRadius:8, marginBottom:10 },
  telegramDot: { width:6, height:6, borderRadius:"50%", background:"#22C55E" },
  telegramText: { color:"#22C55E", fontSize:11, fontWeight:600 },
  userRow: { display:"flex", alignItems:"center", gap:9, padding:"9px 10px", background:"rgba(255,255,255,0.06)", borderRadius:10 },
  userAvatar: { width:30, height:30, borderRadius:"50%", background:"#2563EB", color:"#fff", display:"flex", alignItems:"center", justifyContent:"center", fontSize:11, fontWeight:700, flexShrink:0 },
  userInfo: { flex:1, minWidth:0 },
  userName: { color:"#fff", fontSize:12, fontWeight:600, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" },
  userFirm: { color:"rgba(255,255,255,0.4)", fontSize:11, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" },
  logoutBtn: { background:"transparent", border:"none", color:"rgba(255,255,255,0.3)", cursor:"pointer", padding:4 },
  main: { flex:1, overflow:"auto" },
  topBar: { display:"flex", alignItems:"center", justifyContent:"space-between", padding:"28px 32px 20px", marginBottom:8 },
  pageTitle: { fontSize:22, fontWeight:700, color:"#0F1B3D", margin:0, letterSpacing:"-0.3px" },
  pageSubtitle: { fontSize:13, color:"#6B7280", margin:"4px 0 0" },
  topBarActions: { display:"flex", gap:10 },
};

Object.assign(window, { AppShell, TopBar, shellStyles });
