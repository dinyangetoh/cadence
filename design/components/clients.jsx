// Cadence — Clients v2: enriched People cards + contact status + modals

const contactStatus = (c) => c.lastContact > c.cadence * 1.2 ? "overdue" : "ok";

const ContactBadge = ({ status }) => (
  <span style={{ background: status === "overdue" ? "#FEF2F2" : "#F0FDF4", color: status === "overdue" ? "#EF4444" : "#16A34A", fontSize: 11, fontWeight: 700, borderRadius: 20, padding: "3px 9px" }}>
    contact: {status}
  </span>
);

const BookBadge = ({ risk }) => {
  const map = { red: ["#FEF2F2","#EF4444"], amber: ["#FFFBEB","#D97706"], green: ["#F0FDF4","#16A34A"] };
  const [bg, color] = map[risk];
  return <span style={{ background: bg, color, fontSize: 11, fontWeight: 700, borderRadius: 20, padding: "3px 9px" }}>book: {risk}</span>;
};

// ── DRAFT MESSAGE MODAL ─────────────────────────────────────────
const DraftModal = ({ client, onClose }) => {
  const [loading, setLoading] = React.useState(true);
  const [draft, setDraft] = React.useState("");

  React.useEffect(() => {
    if (!client) return;
    const prompt = `You are Cadence, a relationship intelligence system for financial advisor Michael Adeyemi.
Draft a short, warm, professional outreach message to ${client.name} (AUM: ${fmt(client.aum)}).
Context: last contact ${client.lastContact} days ago. ${client.lifeEvents.length ? "Life events: " + client.lifeEvents.join(", ") + "." : ""} ${client.commitments.length ? "Open commitment: " + client.commitments[0]?.title + "." : ""}
Write a message Michael would send via email or text. 2-4 sentences. Personal, not generic. No subject line. Do not use "I hope this message finds you well".`;
    window.claude.complete({ messages: [{ role: "user", content: prompt }] })
      .then(r => { setDraft(r); setLoading(false); })
      .catch(() => { setDraft("Unable to generate draft. Please try again."); setLoading(false); });
  }, [client?.id]);

  return (
    <div style={modalStyles.overlay} onClick={onClose}>
      <div style={modalStyles.box} onClick={e => e.stopPropagation()}>
        <div style={modalStyles.header}>
          <div>
            <div style={modalStyles.title}>Draft message</div>
            <div style={modalStyles.sub}>For {client?.name} · {client ? fmt(client.aum) : ""}</div>
          </div>
          <button style={modalStyles.close} onClick={onClose}>✕</button>
        </div>
        {loading ? (
          <div style={modalStyles.loading}>
            <div style={modalStyles.loadingDot} />
            <span style={{ color: "#9CA3AF", fontSize: 13 }}>Cadence is drafting…</span>
          </div>
        ) : (
          <>
            <textarea style={modalStyles.textarea} value={draft} onChange={e => setDraft(e.target.value)} rows={6} />
            <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
              <button style={modalStyles.primaryBtn}>Copy to clipboard</button>
              <button style={modalStyles.secondaryBtn} onClick={onClose}>Close</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

// ── VOICE NOTE MODAL ────────────────────────────────────────────
const VoiceNoteModal = ({ onClose }) => {
  const [step, setStep] = React.useState("idle"); // idle | recording | processing | done
  const [seconds, setSeconds] = React.useState(0);
  const [transcript, setTranscript] = React.useState("");
  const [result, setResult] = React.useState(null);
  const timerRef = React.useRef(null);

  const startRecording = () => {
    setStep("recording"); setSeconds(0);
    timerRef.current = setInterval(() => setSeconds(s => { if (s >= 89) { stopRecording(); return s; } return s + 1; }), 1000);
  };

  const stopRecording = () => {
    clearInterval(timerRef.current);
    setStep("processing");
    // Simulate processing
    setTimeout(() => {
      setTranscript("Just spoke to Grace Okafor — Amara got into UT Austin, she wants to keep more liquid for 4 years, I told her I'd send scenarios by Friday.");
      setResult({ client: "Grace Okafor", commitment: "Send portfolio scenarios by Friday", event: "Amara starting UT Austin", riskChange: "Red → Amber" });
      setStep("done");
    }, 2200);
  };

  return (
    <div style={modalStyles.overlay} onClick={onClose}>
      <div style={modalStyles.box} onClick={e => e.stopPropagation()}>
        <div style={modalStyles.header}>
          <div style={modalStyles.title}>Log voice note</div>
          <button style={modalStyles.close} onClick={onClose}>✕</button>
        </div>
        {step === "idle" && (
          <div style={modalStyles.center}>
            <div style={modalStyles.micRing}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
            </div>
            <p style={{ color: "#6B7280", fontSize: 14, textAlign: "center", margin: "12px 0 20px" }}>Record up to 90 seconds after a client call. Cadence will extract the interaction, commitments, and life events automatically.</p>
            <button style={modalStyles.primaryBtn} onClick={startRecording}>Start recording</button>
          </div>
        )}
        {step === "recording" && (
          <div style={modalStyles.center}>
            <div style={{ ...modalStyles.micRing, background: "#FEF2F2", animation: "pulse 1.2s infinite" }}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="#EF4444" stroke="#EF4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
            </div>
            <div style={{ fontSize: 28, fontWeight: 700, color: "#EF4444", margin: "12px 0 4px" }}>{String(Math.floor(seconds/60)).padStart(2,"0")}:{String(seconds%60).padStart(2,"0")}</div>
            <div style={{ color: "#9CA3AF", fontSize: 13, marginBottom: 20 }}>Recording… tap to stop</div>
            <button style={{ ...modalStyles.primaryBtn, background: "#EF4444" }} onClick={stopRecording}>Stop recording</button>
          </div>
        )}
        {step === "processing" && (
          <div style={modalStyles.center}>
            <div style={modalStyles.spinner} />
            <p style={{ color: "#6B7280", fontSize: 14, marginTop: 16 }}>Transcribing and extracting entities…</p>
          </div>
        )}
        {step === "done" && result && (
          <div>
            <div style={modalStyles.transcriptBox}><b style={{ fontSize: 12, color: "#9CA3AF", fontWeight: 700 }}>TRANSCRIPT</b><p style={{ fontSize: 13, color: "#374151", margin: "8px 0 0", lineHeight: 1.7 }}>{transcript}</p></div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 16 }}>
              {[
                { icon: "👤", label: "Client updated", value: result.client },
                { icon: "✅", label: "Commitment logged", value: result.commitment },
                { icon: "🎯", label: "Life event noted", value: result.event },
                { icon: "📊", label: "Risk level changed", value: result.riskChange },
              ].map(r => (
                <div key={r.label} style={modalStyles.resultRow}>
                  <span style={{ fontSize: 18 }}>{r.icon}</span>
                  <div><div style={{ fontSize: 11, color: "#9CA3AF", fontWeight: 700 }}>{r.label}</div><div style={{ fontSize: 13, color: "#111827", fontWeight: 600 }}>{r.value}</div></div>
                </div>
              ))}
            </div>
            <button style={{ ...modalStyles.primaryBtn, marginTop: 20, width: "100%" }} onClick={onClose}>Done</button>
          </div>
        )}
      </div>
    </div>
  );
};

// ── BOOK OF BUSINESS ────────────────────────────────────────────
const BookPage = ({ onClientClick, onVoiceNote }) => {
  const clients = window.CLIENTS;
  const [view, setView] = React.useState("cards");
  const [filter, setFilter] = React.useState("all");
  const [search, setSearch] = React.useState("");
  const [sort, setSort] = React.useState("risk");
  const [draftClient, setDraftClient] = React.useState(null);

  const filtered = clients
    .filter(c => filter === "all" || c.risk === filter)
    .filter(c => c.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      if (sort === "risk") { const o = { red: 0, amber: 1, green: 2 }; return o[a.risk] - o[b.risk] || b.aum - a.aum; }
      if (sort === "aum") return b.aum - a.aum;
      if (sort === "contact") return b.lastContact - a.lastContact;
      return 0;
    });

  return (
    <div style={clientStyles2.root}>
      <TopBar
        title="People"
        subtitle={`${clients.length} clients · ${fmt(clients.reduce((s,c)=>s+c.aum,0))} total AUM`}
        actions={
          <div style={{ display: "flex", gap: 10 }}>
            <button style={clientStyles2.importBtn} onClick={onVoiceNote}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/></svg>
              Log note
            </button>
            <button style={clientStyles2.importBtn}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
              Import CSV
            </button>
            <button style={clientStyles2.addBtn}>+ Add client</button>
          </div>
        }
      />

      {/* Controls */}
      <div style={clientStyles2.controls}>
        <div style={{ position: "relative", flex: 1, maxWidth: 300 }}>
          <svg style={{ position:"absolute", left:12, top:"50%", transform:"translateY(-50%)", color:"#9CA3AF" }} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input style={clientStyles2.search} placeholder="Search clients…" value={search} onChange={e=>setSearch(e.target.value)} />
        </div>
        <div style={{ display:"flex", gap:6 }}>
          {[["all","All"],["red","High Risk"],["amber","Monitor"],["green","Healthy"]].map(([k,l]) => (
            <button key={k} style={{ ...clientStyles2.filterBtn, ...(filter===k?clientStyles2.filterBtnActive:{}) }} onClick={()=>setFilter(k)}>{l}</button>
          ))}
        </div>
        <select style={clientStyles2.sortSelect} value={sort} onChange={e=>setSort(e.target.value)}>
          <option value="risk">Risk</option>
          <option value="aum">AUM</option>
          <option value="contact">Last contact</option>
        </select>
        <div style={{ display:"flex", gap:4 }}>
          {["cards","table"].map(v => (
            <button key={v} onClick={()=>setView(v)} style={{ ...clientStyles2.viewBtn, ...(view===v?clientStyles2.viewBtnActive:{}) }}>
              {v==="cards"?"⊞ Cards":"☰ Table"}
            </button>
          ))}
        </div>
      </div>

      {/* Cards view */}
      {view === "cards" && (
        <div style={clientStyles2.cardsGrid}>
          {filtered.map(c => {
            const cs = contactStatus(c);
            return (
              <div key={c.id} style={clientStyles2.card} onClick={() => onClientClick(c.id)}>
                <div style={clientStyles2.cardTop}>
                  <div style={{ display:"flex", alignItems:"center", gap:12 }}>
                    <div style={{ width:40, height:40, borderRadius:12, background: c.risk==="red"?"#FEF2F2":c.risk==="amber"?"#FFFBEB":"#F0FDF4", color: c.risk==="red"?"#EF4444":c.risk==="amber"?"#D97706":"#16A34A", display:"flex", alignItems:"center", justifyContent:"center", fontSize:13, fontWeight:800 }}>{c.initials}</div>
                    <div>
                      <div style={{ fontSize:15, fontWeight:700, color:"#0F1B3D" }}>{c.name}</div>
                      <div style={{ fontSize:11, color:"#9CA3AF", marginTop:1 }}>{c.company}</div>
                    </div>
                  </div>
                  <div style={{ display:"flex", gap:6, flexWrap:"wrap", justifyContent:"flex-end" }}>
                    <ContactBadge status={cs} />
                    <BookBadge risk={c.risk} />
                  </div>
                </div>
                <div style={clientStyles2.cardMeta}>
                  <span style={{ color:"#9CA3AF" }}>client</span> · <span style={{ color:"#9CA3AF" }}>priority high</span> · every {c.cadence}d · <span style={{ color:"#2563EB", fontWeight:600 }}>AUM {fmt(c.aum)}</span>
                </div>
                <div style={{ fontSize:12, color:"#6B7280", marginTop:2 }}>Last contact: {new Date(Date.now() - c.lastContact*86400000).toISOString().slice(0,10)}</div>
                {c.lifeEvents.length > 0 && (
                  <div style={clientStyles2.lifeContext}>
                    <span style={{ fontWeight:700, color:"#1D4ED8" }}>Life context:</span> {c.lifeEvents.join(". ")}
                  </div>
                )}
                {c.notes && <div style={clientStyles2.notes}>{c.notes}</div>}
                <div style={clientStyles2.cardFooter}>
                  {c.openItems > 0 && <span style={{ background:"#FEF3C7", color:"#D97706", fontSize:11, fontWeight:700, borderRadius:5, padding:"3px 8px" }}>{c.openItems} open commitment{c.openItems>1?"s":""}</span>}
                  {c.renewal && <span style={{ background:"#EFF6FF", color:"#2563EB", fontSize:11, fontWeight:700, borderRadius:5, padding:"3px 8px" }}>Renewal in {c.renewal}d</span>}
                  <button style={{ marginLeft:"auto", padding:"6px 12px", background:"#F3F4F6", color:"#374151", border:"none", borderRadius:7, fontSize:12, fontWeight:600, cursor:"pointer", fontFamily:"'Plus Jakarta Sans',sans-serif" }}
                    onClick={e => { e.stopPropagation(); setDraftClient(c); }}>Draft message</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Table view */}
      {view === "table" && (
        <div style={{ margin:"0 32px" }}>
          <div style={{ background:"#fff", borderRadius:14, padding:"0 24px", boxShadow:"0 1px 2px rgba(0,0,0,0.06)" }}>
            <table style={{ width:"100%", borderCollapse:"collapse" }}>
              <thead>
                <tr>{["Client","AUM","Score","Status","Contact","Items","Renewal",""].map(h=><th key={h} style={clientStyles2.th}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {filtered.map(c => (
                  <tr key={c.id} style={{ cursor:"pointer" }} onClick={()=>onClientClick(c.id)}>
                    <td style={clientStyles2.td}>
                      <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                        <div style={{ width:32, height:32, borderRadius:8, background: c.risk==="red"?"#FEF2F2":c.risk==="amber"?"#FFFBEB":"#F0FDF4", color: c.risk==="red"?"#EF4444":c.risk==="amber"?"#D97706":"#16A34A", display:"flex", alignItems:"center", justifyContent:"center", fontSize:11, fontWeight:800 }}>{c.initials}</div>
                        <div><div style={{ fontWeight:600, color:"#111827", fontSize:14 }}>{c.name}</div><div style={{ fontSize:11, color:"#9CA3AF" }}>{c.company}</div></div>
                      </div>
                    </td>
                    <td style={{ ...clientStyles2.td, fontWeight:700, color:"#0F1B3D" }}>{fmt(c.aum)}</td>
                    <td style={clientStyles2.td}>
                      <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                        <div style={{ width:48, height:5, borderRadius:3, background:"#F3F4F6" }}><div style={{ height:"100%", width:`${c.healthScore}%`, background: c.healthScore>75?"#10B981":c.healthScore>45?"#F59E0B":"#EF4444", borderRadius:3 }} /></div>
                        <span style={{ fontSize:12, fontWeight:700, color:"#374151" }}>{c.healthScore}</span>
                      </div>
                    </td>
                    <td style={clientStyles2.td}><RiskBadge risk={c.risk} /></td>
                    <td style={{ ...clientStyles2.td, color:c.lastContact>60?"#EF4444":c.lastContact>30?"#D97706":"#6B7280", fontWeight:c.lastContact>60?700:400 }}>{c.lastContact}d ago</td>
                    <td style={clientStyles2.td}>{c.openItems>0?<span style={{ background:"#FEF3C7", color:"#D97706", fontSize:11, fontWeight:700, borderRadius:5, padding:"3px 7px" }}>{c.openItems}</span>:<span style={{ color:"#D1D5DB" }}>—</span>}</td>
                    <td style={clientStyles2.td}>{c.renewal?<span style={{ background:"#EFF6FF", color:"#2563EB", fontSize:11, fontWeight:700, borderRadius:5, padding:"3px 7px" }}>{c.renewal}d</span>:<span style={{ color:"#D1D5DB" }}>—</span>}</td>
                    <td style={clientStyles2.td}><button style={{ padding:"5px 10px", background:"#F3F4F6", color:"#374151", border:"none", borderRadius:6, fontSize:11, fontWeight:600, cursor:"pointer", fontFamily:"'Plus Jakarta Sans',sans-serif" }} onClick={e=>{e.stopPropagation();setDraftClient(c);}}>Draft</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {draftClient && <DraftModal client={draftClient} onClose={() => setDraftClient(null)} />}
    </div>
  );
};

// ── CLIENT DETAIL ────────────────────────────────────────────────
const ClientDetail = ({ clientId, onBack, onVoiceNote }) => {
  const client = window.CLIENTS.find(c => c.id === clientId);
  const [activeTab, setActiveTab] = React.useState("overview");
  const [draftOpen, setDraftOpen] = React.useState(false);
  if (!client) return null;
  const riskColor = client.risk==="red"?"#EF4444":client.risk==="amber"?"#D97706":"#10B981";
  const riskBg = client.risk==="red"?"#FEF2F2":client.risk==="amber"?"#FFFBEB":"#F0FDF4";
  const cs = contactStatus(client);

  return (
    <div style={clientStyles2.root}>
      <div style={{ padding:"28px 32px 0" }}>
        <button style={clientStyles2.backBtn} onClick={onBack}>← Back to people</button>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:20 }}>
          <div style={{ display:"flex", alignItems:"center", gap:20 }}>
            <div style={{ width:64, height:64, borderRadius:16, background:riskBg, color:riskColor, display:"flex", alignItems:"center", justifyContent:"center", fontSize:22, fontWeight:700 }}>{client.initials}</div>
            <div>
              <h1 style={{ fontSize:24, fontWeight:700, color:"#0F1B3D", margin:"0 0 4px", letterSpacing:"-0.3px" }}>{client.name}</h1>
              <div style={{ fontSize:13, color:"#6B7280" }}>{client.role} · {client.company}</div>
              <div style={{ display:"flex", gap:8, marginTop:8, flexWrap:"wrap" }}>
                <ContactBadge status={cs} />
                <BookBadge risk={client.risk} />
                <span style={{ background:"#F3F4F6", color:"#374151", fontSize:11, fontWeight:600, borderRadius:20, padding:"3px 9px" }}>score: {client.healthScore}</span>
                {client.renewal && <span style={{ background:"#EFF6FF", color:"#2563EB", fontSize:11, fontWeight:600, borderRadius:20, padding:"3px 9px" }}>renewal in {client.renewal}d</span>}
              </div>
            </div>
          </div>
          <div style={{ display:"flex", gap:10 }}>
            <button style={clientStyles2.importBtn} onClick={onVoiceNote}>Log call</button>
            <button style={clientStyles2.addBtn} onClick={() => setDraftOpen(true)}>Draft message</button>
          </div>
        </div>

        <div style={{ display:"flex", gap:0, background:"#fff", borderRadius:12, padding:"0 8px", boxShadow:"0 1px 2px rgba(0,0,0,0.05)", marginBottom:0 }}>
          {[["AUM", fmt(client.aum), false],["Last contact", `${client.lastContact}d ago`, client.lastContact>60],["Cadence", `Every ${client.cadence}d`, false],["Commitments", client.openItems, client.openItems>0],["Life events", client.lifeEvents.length||"None", false]].map(([l,v,alert]) => (
            <div key={l} style={{ flex:1, padding:"16px 20px", borderRight:"1px solid #F3F4F6" }}>
              <div style={{ fontSize:11, color:"#9CA3AF", fontWeight:700, textTransform:"uppercase", letterSpacing:"0.4px" }}>{l}</div>
              <div style={{ fontSize:18, fontWeight:700, color:alert?"#EF4444":"#0F1B3D", marginTop:4 }}>{v}</div>
            </div>
          ))}
        </div>

        <div style={{ display:"flex", gap:0, borderBottom:"1px solid #E5E7EB", marginTop:20 }}>
          {["overview","timeline","commitments"].map(t => (
            <button key={t} style={{ padding:"12px 20px", border:"none", background:"none", fontSize:14, fontWeight:600, color: activeTab===t?"#2563EB":"#9CA3AF", cursor:"pointer", fontFamily:"'Plus Jakarta Sans',sans-serif", borderBottom: activeTab===t?"2px solid #2563EB":"2px solid transparent", marginBottom:"-1px" }} onClick={()=>setActiveTab(t)}>
              {t.charAt(0).toUpperCase()+t.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div style={{ padding:"20px 32px 40px" }}>
        {activeTab==="overview" && (
          <div style={{ display:"flex", gap:16 }}>
            <div style={{ flex:1, display:"flex", flexDirection:"column", gap:16 }}>
              {client.notes && <div style={clientStyles2.detailCard}><div style={clientStyles2.detailCardLabel}>Cadence insight</div><p style={{ fontSize:14, color:"#374151", lineHeight:1.7, margin:0, borderLeft:"3px solid #2563EB", paddingLeft:12 }}>{client.notes}</p></div>}
              {client.lifeEvents.length>0 && <div style={clientStyles2.detailCard}><div style={clientStyles2.detailCardLabel}>Life events</div>{client.lifeEvents.map((e,i)=><div key={i} style={{ padding:"8px 0", borderBottom:"1px solid #F3F4F6", display:"flex", gap:10, fontSize:14, color:"#374151" }}><span>🎯</span>{e}</div>)}</div>}
              <div style={clientStyles2.detailCard}><div style={clientStyles2.detailCardLabel}>Contact</div><div style={{ fontSize:14, color:"#374151", display:"flex", flexDirection:"column", gap:8 }}><div>📧 {client.email}</div><div>📞 {client.phone}</div></div></div>
            </div>
            <div style={{ flex:1.4, display:"flex", flexDirection:"column", gap:16 }}>
              <div style={clientStyles2.detailCard}>
                <div style={clientStyles2.detailCardLabel}>Recent interactions</div>
                {client.interactions.map((ix,i)=>(
                  <div key={i} style={{ padding:"12px 0", borderBottom:i<client.interactions.length-1?"1px solid #F3F4F6":"none" }}>
                    <div style={{ display:"flex", justifyContent:"space-between", marginBottom:4 }}><span style={{ fontSize:12, fontWeight:700, color:"#2563EB" }}>{ix.type}</span><span style={{ fontSize:12, color:"#9CA3AF" }}>{ix.date}</span></div>
                    <p style={{ fontSize:13, color:"#374151", lineHeight:1.6, margin:0 }}>{ix.summary}</p>
                    <span style={{ fontSize:11, fontWeight:600, background:ix.sentiment==="positive"?"#F0FDF4":ix.sentiment==="negative"?"#FEF2F2":"#F3F4F6", color:ix.sentiment==="positive"?"#16A34A":ix.sentiment==="negative"?"#EF4444":"#6B7280", borderRadius:4, padding:"2px 6px", marginTop:4, display:"inline-block" }}>{ix.sentiment}</span>
                  </div>
                ))}
              </div>
              {client.commitments.length>0 && <div style={clientStyles2.detailCard}><div style={clientStyles2.detailCardLabel}>Open commitments</div>{client.commitments.map((cm,i)=><div key={i} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 0", borderBottom:"1px solid #F3F4F6" }}><span style={{ fontSize:14, color:"#374151" }}>{cm.title}</span><span style={{ background:cm.status==="overdue"?"#FEF2F2":"#FFFBEB", color:cm.status==="overdue"?"#EF4444":"#D97706", fontSize:11, fontWeight:700, borderRadius:5, padding:"3px 8px" }}>{cm.status==="overdue"?`${Math.abs(cm.due)}d overdue`:`due in ${cm.due}d`}</span></div>)}</div>}
            </div>
          </div>
        )}
        {activeTab==="timeline" && (
          <div style={clientStyles2.detailCard}>
            <div style={clientStyles2.detailCardLabel}>Full interaction history</div>
            {client.interactions.map((ix,i)=>(
              <div key={i} style={{ display:"flex", gap:16, padding:"16px 0", borderBottom:i<client.interactions.length-1?"1px solid #F3F4F6":"none" }}>
                <div style={{ width:40, height:40, borderRadius:10, background:"#EFF6FF", color:"#2563EB", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, fontSize:18 }}>{ix.type==="Call"?"📞":ix.type==="Meeting"?"🤝":"📧"}</div>
                <div style={{ flex:1 }}><div style={{ display:"flex", justifyContent:"space-between" }}><span style={{ fontSize:13, fontWeight:700, color:"#111827" }}>{ix.type}</span><span style={{ fontSize:12, color:"#9CA3AF" }}>{ix.date}</span></div><p style={{ fontSize:14, color:"#374151", lineHeight:1.7, margin:"6px 0 0" }}>{ix.summary}</p></div>
              </div>
            ))}
          </div>
        )}
        {activeTab==="commitments" && (
          <div style={clientStyles2.detailCard}>
            <div style={clientStyles2.detailCardLabel}>All commitments</div>
            {client.commitments.length===0?<p style={{ fontSize:14, color:"#9CA3AF", padding:"20px 0" }}>No open commitments.</p>:client.commitments.map((cm,i)=>(
              <div key={i} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"14px 0", borderBottom:"1px solid #F3F4F6" }}>
                <div><div style={{ fontSize:14, fontWeight:600, color:"#111827" }}>{cm.title}</div><div style={{ fontSize:12, color:"#9CA3AF", marginTop:2 }}>{cm.status}</div></div>
                <span style={{ background:cm.status==="overdue"?"#FEF2F2":"#FFFBEB", color:cm.status==="overdue"?"#EF4444":"#D97706", fontSize:12, fontWeight:700, borderRadius:6, padding:"4px 10px" }}>{cm.status==="overdue"?`${Math.abs(cm.due)}d overdue`:`Due in ${cm.due}d`}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      {draftOpen && <DraftModal client={client} onClose={() => setDraftOpen(false)} />}
    </div>
  );
};

// ── MORNING BRIEF PAGE ───────────────────────────────────────────
const BriefPage = ({ onClientClick }) => {
  const brief = window.MORNING_BRIEF;
  const sections = [
    { key:"one_action", type:"URGENT ACTION", color:"#EF4444", bg:"#FEF2F2", data: brief.one_action },
    { key:"radar", type:"ON YOUR RADAR", color:"#D97706", bg:"#FFFBEB", data: brief.radar },
    { key:"flag", type:"FLAG", color:"#7C3AED", bg:"#F5F3FF", data: brief.flag },
  ];
  return (
    <div style={clientStyles2.root}>
      <TopBar title="Morning Brief" subtitle={brief.date} />
      <div style={{ padding:"0 32px 40px" }}>
        <div style={{ background:"#0D1B3E", borderRadius:16, padding:"28px 32px", marginBottom:24, display:"flex", justifyContent:"space-between", alignItems:"center" }}>
          <div><div style={{ color:"rgba(255,255,255,0.5)", fontSize:12, fontWeight:600, letterSpacing:"0.5px", textTransform:"uppercase", marginBottom:6 }}>Your book needs attention in 3 places today.</div><div style={{ color:"#fff", fontSize:22, fontWeight:700, letterSpacing:"-0.3px" }}>Good morning, Michael.</div></div>
          <div style={{ color:"rgba(255,255,255,0.3)", fontSize:40 }}>☀️</div>
        </div>
        <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
          {sections.map(s=>(
            <div key={s.key} style={{ background:"#fff", borderRadius:14, padding:"24px 28px", boxShadow:"0 1px 2px rgba(0,0,0,0.06)", borderLeft:`4px solid ${s.color}` }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
                <div style={{ flex:1 }}>
                  <span style={{ background:s.bg, color:s.color, fontSize:10, fontWeight:800, letterSpacing:"1px", borderRadius:5, padding:"3px 8px" }}>{s.type}</span>
                  <div style={{ fontSize:16, fontWeight:700, color:"#0F1B3D", margin:"10px 0 8px" }}>{s.data.client} · <span style={{ color:"#2563EB" }}>{s.data.aum}</span></div>
                  <p style={{ fontSize:15, color:"#374151", lineHeight:1.8, margin:0, maxWidth:620 }}>{s.data.message}</p>
                </div>
                <button style={clientStyles2.addBtn} onClick={()=>onClientClick(s.data.clientId)}>View client →</button>
              </div>
            </div>
          ))}
        </div>
        <div style={{ marginTop:24, padding:"20px 24px", background:"#F8F9FB", borderRadius:12, border:"1px solid #E5E7EB" }}>
          <div style={{ fontSize:13, fontWeight:700, color:"#374151", marginBottom:4 }}>Revenue at risk summary</div>
          <div style={{ fontSize:13, color:"#6B7280", lineHeight:1.7 }}><b style={{ color:"#EF4444" }}>$4.2M</b> high-risk AUM across 4 clients · <b style={{ color:"#D97706" }}>$5.2M</b> amber AUM requires monitoring · Estimated <b style={{ color:"#EF4444" }}>$37K</b> annual fees at risk · 3 calls this week could recover <b style={{ color:"#10B981" }}>~$27K</b></div>
        </div>
      </div>
    </div>
  );
};

const modalStyles = {
  overlay: { position:"fixed", inset:0, background:"rgba(0,0,0,0.45)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:1000 },
  box: { background:"#fff", borderRadius:20, padding:"28px 32px", width:480, maxWidth:"90vw", boxShadow:"0 24px 60px rgba(0,0,0,0.2)", fontFamily:"'Plus Jakarta Sans',sans-serif" },
  header: { display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:20 },
  title: { fontSize:18, fontWeight:700, color:"#0F1B3D", letterSpacing:"-0.2px" },
  sub: { fontSize:13, color:"#6B7280", marginTop:3 },
  close: { background:"none", border:"none", fontSize:16, color:"#9CA3AF", cursor:"pointer", padding:4 },
  loading: { display:"flex", alignItems:"center", gap:12, padding:"24px 0" },
  loadingDot: { width:8, height:8, borderRadius:"50%", background:"#2563EB", animation:"pulse 1s infinite" },
  textarea: { width:"100%", padding:"12px 14px", border:"1.5px solid #E5E7EB", borderRadius:10, fontSize:14, fontFamily:"'Plus Jakarta Sans',sans-serif", lineHeight:1.7, resize:"vertical", outline:"none", boxSizing:"border-box", color:"#374151" },
  primaryBtn: { padding:"10px 20px", background:"#0D1B3E", color:"#fff", border:"none", borderRadius:8, fontSize:13, fontWeight:700, cursor:"pointer", fontFamily:"'Plus Jakarta Sans',sans-serif" },
  secondaryBtn: { padding:"10px 20px", background:"#F3F4F6", color:"#374151", border:"none", borderRadius:8, fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"'Plus Jakarta Sans',sans-serif" },
  center: { display:"flex", flexDirection:"column", alignItems:"center", padding:"12px 0" },
  micRing: { width:72, height:72, borderRadius:"50%", background:"#EFF6FF", display:"flex", alignItems:"center", justifyContent:"center", color:"#2563EB" },
  transcriptBox: { background:"#F8F9FB", borderRadius:10, padding:"14px 16px", border:"1px solid #E5E7EB" },
  resultRow: { display:"flex", alignItems:"center", gap:12, padding:"10px 14px", background:"#F8F9FB", borderRadius:10 },
  spinner: { width:32, height:32, border:"3px solid #E5E7EB", borderTop:"3px solid #2563EB", borderRadius:"50%", animation:"spin 0.8s linear infinite" },
};

const clientStyles2 = {
  root: { minHeight:"100%", boxSizing:"border-box" },
  controls: { display:"flex", alignItems:"center", gap:10, padding:"0 32px", marginBottom:16, flexWrap:"wrap" },
  search: { width:"100%", padding:"9px 12px 9px 34px", border:"1.5px solid #E5E7EB", borderRadius:8, fontSize:13, fontFamily:"'Plus Jakarta Sans',sans-serif", outline:"none", background:"#fff", boxSizing:"border-box" },
  filterBtn: { padding:"7px 14px", border:"1.5px solid #E5E7EB", borderRadius:7, background:"#fff", fontSize:12, fontWeight:600, color:"#374151", cursor:"pointer", fontFamily:"'Plus Jakarta Sans',sans-serif" },
  filterBtnActive: { background:"#0D1B3E", color:"#fff", border:"1.5px solid #0D1B3E" },
  sortSelect: { padding:"7px 12px", border:"1.5px solid #E5E7EB", borderRadius:7, background:"#fff", fontSize:13, fontFamily:"'Plus Jakarta Sans',sans-serif", outline:"none", color:"#374151" },
  viewBtn: { padding:"7px 12px", border:"1.5px solid #E5E7EB", borderRadius:7, background:"#fff", fontSize:12, fontWeight:600, color:"#6B7280", cursor:"pointer", fontFamily:"'Plus Jakarta Sans',sans-serif" },
  viewBtnActive: { background:"#0D1B3E", color:"#fff", border:"1.5px solid #0D1B3E" },
  importBtn: { display:"flex", alignItems:"center", gap:7, padding:"9px 16px", background:"#fff", color:"#374151", border:"1.5px solid #E5E7EB", borderRadius:8, fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"'Plus Jakarta Sans',sans-serif" },
  addBtn: { padding:"9px 18px", background:"#2563EB", color:"#fff", border:"none", borderRadius:8, fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"'Plus Jakarta Sans',sans-serif" },
  cardsGrid: { display:"grid", gridTemplateColumns:"repeat(auto-fill, minmax(380px,1fr))", gap:16, padding:"0 32px 40px" },
  card: { background:"#fff", borderRadius:14, padding:"20px", boxShadow:"0 1px 2px rgba(0,0,0,0.06)", cursor:"pointer", display:"flex", flexDirection:"column", gap:8 },
  cardTop: { display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:12 },
  cardMeta: { fontSize:12, color:"#6B7280", lineHeight:1.5 },
  lifeContext: { fontSize:12, color:"#1D4ED8", background:"#EFF6FF", borderRadius:6, padding:"8px 10px", lineHeight:1.6 },
  notes: { fontSize:12, color:"#6B7280", lineHeight:1.5, fontStyle:"italic" },
  cardFooter: { display:"flex", alignItems:"center", gap:8, flexWrap:"wrap", marginTop:4 },
  backBtn: { background:"none", border:"none", color:"#6B7280", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"'Plus Jakarta Sans',sans-serif", padding:0, marginBottom:20, display:"block" },
  detailCard: { background:"#fff", borderRadius:14, padding:"20px 24px", boxShadow:"0 1px 2px rgba(0,0,0,0.06)" },
  detailCardLabel: { fontSize:11, fontWeight:700, color:"#9CA3AF", textTransform:"uppercase", letterSpacing:"0.5px", marginBottom:14 },
  th: { textAlign:"left", fontSize:11, fontWeight:700, color:"#9CA3AF", letterSpacing:"0.5px", textTransform:"uppercase", padding:"14px 10px 12px 0", borderBottom:"1px solid #F3F4F6" },
  td: { padding:"13px 10px 13px 0", borderBottom:"1px solid #F8F9FB", fontSize:13, color:"#374151", verticalAlign:"middle" },
};

// Inject animation keyframes
const s2 = document.createElement("style");
s2.textContent = `@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}} @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.4}}`;
document.head.appendChild(s2);

Object.assign(window, { BookPage, ClientDetail, BriefPage, DraftModal, VoiceNoteModal, clientStyles2, modalStyles, contactStatus });
