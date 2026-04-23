// Cadence — Auth Pages (Login + Signup)

const AuthPage = ({ onAuth }) => {
  const [mode, setMode] = React.useState("login"); // login | signup | onboard
  const [step, setStep] = React.useState(1);
  const [form, setForm] = React.useState({ email: "", password: "", name: "", firm: "", aum: "" });
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleLogin = (e) => {
    e.preventDefault();
    setError("");
    if (!form.email || !form.password) return setError("Please fill in all fields.");
    setLoading(true);
    setTimeout(() => { setLoading(false); onAuth(); }, 1200);
  };

  const handleSignup = (e) => {
    e.preventDefault();
    if (step === 1) {
      if (!form.email || !form.password) return setError("Please fill in all fields.");
      setError(""); setStep(2);
    } else {
      if (!form.name) return setError("Please enter your name.");
      setLoading(true);
      setTimeout(() => { setLoading(false); setMode("onboard"); }, 1000);
    }
  };

  const handleDemo = () => { setLoading(true); setTimeout(() => { setLoading(false); onAuth(); }, 800); };

  if (mode === "onboard") return <OnboardPage onDone={onAuth} />;

  return (
    <div style={authStyles.root}>
      <div style={authStyles.left}>
        <div style={authStyles.leftInner}>
          <div style={authStyles.brand}>
            <div style={authStyles.brandMark}>C</div>
            <span style={authStyles.brandName}>Cadence</span>
          </div>
          <h1 style={authStyles.headline}>Protect your revenue.<br />Every relationship, every day.</h1>
          <p style={authStyles.sub}>Cadence monitors your entire book of business, surfaces who needs attention today, and tells you exactly why — before a client goes quiet.</p>
          <div style={authStyles.testimonial}>
            <p style={authStyles.quote}>"I used to lose sleep not knowing which client was drifting. Now I know before they do."</p>
            <div style={authStyles.quoteAuthor}>
              <div style={authStyles.quoteAvatar}>RA</div>
              <div>
                <div style={authStyles.quoteNameText}>Rachel Abramowitz</div>
                <div style={authStyles.quoteRole}>Independent RIA · $48M AUM</div>
              </div>
            </div>
          </div>
          <div style={authStyles.stats}>
            {[["$2.4M", "avg AUM recovered"], ["134→8", "days avg gap reduced"], ["92%", "brief delivery rate"]].map(([val, label]) => (
              <div key={label} style={authStyles.stat}>
                <div style={authStyles.statVal}>{val}</div>
                <div style={authStyles.statLabel}>{label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={authStyles.right}>
        <div style={authStyles.card}>
          {mode === "login" ? (
            <>
              <h2 style={authStyles.cardTitle}>Welcome back</h2>
              <p style={authStyles.cardSub}>Sign in to your Cadence dashboard</p>
              <form onSubmit={handleLogin}>
                <label style={authStyles.label}>Email</label>
                <input style={authStyles.input} type="email" placeholder="michael@adewealth.com" value={form.email} onChange={e => set("email", e.target.value)} />
                <label style={authStyles.label}>Password</label>
                <input style={authStyles.input} type="password" placeholder="••••••••" value={form.password} onChange={e => set("password", e.target.value)} />
                {error && <p style={authStyles.error}>{error}</p>}
                <button style={{ ...authStyles.btn, opacity: loading ? 0.7 : 1 }} type="submit" disabled={loading}>
                  {loading ? "Signing in…" : "Sign in"}
                </button>
              </form>
              <div style={authStyles.divider}><span>or</span></div>
              <button style={authStyles.demoBtn} onClick={handleDemo}>View demo — Michael Adeyemi</button>
              <p style={authStyles.switchText}>No account? <span style={authStyles.switchLink} onClick={() => { setMode("signup"); setStep(1); setError(""); }}>Create one</span></p>
            </>
          ) : (
            <>
              <div style={authStyles.stepRow}>
                <div style={authStyles.stepDot(step >= 1)}>1</div>
                <div style={authStyles.stepLine(step >= 2)} />
                <div style={authStyles.stepDot(step >= 2)}>2</div>
              </div>
              <h2 style={authStyles.cardTitle}>{step === 1 ? "Create your account" : "Tell us about your practice"}</h2>
              <p style={authStyles.cardSub}>{step === 1 ? "Start protecting your book of business" : "Help Cadence calibrate to your practice"}</p>
              <form onSubmit={handleSignup}>
                {step === 1 ? (
                  <>
                    <label style={authStyles.label}>Work email</label>
                    <input style={authStyles.input} type="email" placeholder="you@yourfirm.com" value={form.email} onChange={e => set("email", e.target.value)} />
                    <label style={authStyles.label}>Password</label>
                    <input style={authStyles.input} type="password" placeholder="At least 8 characters" value={form.password} onChange={e => set("password", e.target.value)} />
                  </>
                ) : (
                  <>
                    <label style={authStyles.label}>Your name</label>
                    <input style={authStyles.input} type="text" placeholder="Michael Adeyemi" value={form.name} onChange={e => set("name", e.target.value)} />
                    <label style={authStyles.label}>Firm name</label>
                    <input style={authStyles.input} type="text" placeholder="Adeyemi Wealth Partners" value={form.firm} onChange={e => set("firm", e.target.value)} />
                    <label style={authStyles.label}>Approximate AUM</label>
                    <select style={authStyles.input} value={form.aum} onChange={e => set("aum", e.target.value)}>
                      <option value="">Select range</option>
                      <option>Under $10M</option>
                      <option>$10M – $50M</option>
                      <option>$50M – $100M</option>
                      <option>$100M – $200M</option>
                      <option>Over $200M</option>
                    </select>
                  </>
                )}
                {error && <p style={authStyles.error}>{error}</p>}
                <button style={{ ...authStyles.btn, opacity: loading ? 0.7 : 1 }} type="submit" disabled={loading}>
                  {loading ? "Creating account…" : step === 1 ? "Continue" : "Create account"}
                </button>
              </form>
              <p style={authStyles.switchText}>Already have an account? <span style={authStyles.switchLink} onClick={() => { setMode("login"); setError(""); }}>Sign in</span></p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

const OnboardPage = ({ onDone }) => {
  const [step, setStep] = React.useState(0);
  const steps = [
    {
      icon: "📬", title: "Connect Telegram",
      desc: "Your primary interface for voice notes, morning briefs, and proactive nudges. Scan the QR code or click the link to connect your account.",
      action: "Connect Telegram", skip: true,
    },
    {
      icon: "📋", title: "Import your client list",
      desc: "Export a CSV from Redtail, Wealthbox, or any CRM. Cadence will parse it and bootstrap your relationship graph immediately.",
      action: "Upload CSV", skip: true,
    },
    {
      icon: "📅", title: "Connect Google Calendar",
      desc: "Cadence reads your upcoming meetings to inform your morning brief and prompts you for a voice note after every client call.",
      action: "Connect Google Calendar", skip: true,
    },
    {
      icon: "⏰", title: "Set your brief time",
      desc: "What time should your morning brief arrive? We'll deliver your 3-item daily intelligence every morning at this time.",
      action: "Set to 7:30 AM", skip: false,
    },
  ];
  const current = steps[step];

  return (
    <div style={authStyles.onboardRoot}>
      <div style={authStyles.brand} >
        <div style={authStyles.brandMark}>C</div>
        <span style={{ ...authStyles.brandName, color: "#0F1B3D" }}>Cadence</span>
      </div>
      <div style={authStyles.onboardCard}>
        <div style={authStyles.onboardProgress}>
          {steps.map((_, i) => <div key={i} style={authStyles.progressDot(i <= step)} />)}
        </div>
        <div style={authStyles.onboardIcon}>{current.icon}</div>
        <h2 style={authStyles.onboardTitle}>{current.title}</h2>
        <p style={authStyles.onboardDesc}>{current.desc}</p>
        {step === 3 && (
          <div style={authStyles.timeRow}>
            {["6:00 AM","6:30 AM","7:00 AM","7:30 AM","8:00 AM","8:30 AM"].map(t => (
              <div key={t} style={{ ...authStyles.timeChip, ...(t === "7:30 AM" ? authStyles.timeChipActive : {}) }}>{t}</div>
            ))}
          </div>
        )}
        <button style={authStyles.btn} onClick={() => step < steps.length - 1 ? setStep(s => s + 1) : onDone()}>
          {step < steps.length - 1 ? current.action : "Go to dashboard →"}
        </button>
        {current.skip && step < steps.length - 1 && (
          <button style={authStyles.skipBtn} onClick={() => setStep(s => s + 1)}>Skip for now</button>
        )}
      </div>
    </div>
  );
};

const authStyles = {
  root: { display: "flex", minHeight: "100vh", fontFamily: "'Plus Jakarta Sans', sans-serif" },
  left: { flex: 1, background: "#0D1B3E", display: "flex", alignItems: "center", padding: "60px" },
  leftInner: { maxWidth: 480 },
  brand: { display: "flex", alignItems: "center", gap: 10, marginBottom: 48 },
  brandMark: { width: 36, height: 36, borderRadius: 10, background: "#2563EB", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 18 },
  brandName: { color: "#fff", fontSize: 20, fontWeight: 700, letterSpacing: "-0.3px" },
  headline: { color: "#fff", fontSize: 36, fontWeight: 700, lineHeight: 1.2, letterSpacing: "-0.5px", margin: "0 0 16px" },
  sub: { color: "rgba(255,255,255,0.6)", fontSize: 16, lineHeight: 1.7, margin: "0 0 40px" },
  testimonial: { background: "rgba(255,255,255,0.06)", borderRadius: 12, padding: "24px", marginBottom: 36, borderLeft: "3px solid #2563EB" },
  quote: { color: "rgba(255,255,255,0.85)", fontSize: 15, lineHeight: 1.6, fontStyle: "italic", margin: "0 0 16px" },
  quoteAuthor: { display: "flex", alignItems: "center", gap: 12 },
  quoteAvatar: { width: 36, height: 36, borderRadius: "50%", background: "#2563EB", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700 },
  quoteNameText: { color: "#fff", fontSize: 13, fontWeight: 600 },
  quoteRole: { color: "rgba(255,255,255,0.5)", fontSize: 12 },
  stats: { display: "flex", gap: 32 },
  stat: {},
  statVal: { color: "#fff", fontSize: 26, fontWeight: 700, letterSpacing: "-0.5px" },
  statLabel: { color: "rgba(255,255,255,0.4)", fontSize: 12, marginTop: 2 },
  right: { width: 480, display: "flex", alignItems: "center", justifyContent: "center", padding: "40px 32px", background: "#F8F9FB" },
  card: { width: "100%", background: "#fff", borderRadius: 16, padding: "40px", boxShadow: "0 1px 3px rgba(0,0,0,0.08), 0 8px 24px rgba(0,0,0,0.06)" },
  cardTitle: { fontSize: 24, fontWeight: 700, color: "#0F1B3D", margin: "0 0 6px", letterSpacing: "-0.3px" },
  cardSub: { fontSize: 14, color: "#6B7280", margin: "0 0 28px" },
  label: { display: "block", fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6 },
  input: { display: "block", width: "100%", padding: "11px 14px", borderRadius: 8, border: "1.5px solid #E5E7EB", fontSize: 14, color: "#111827", marginBottom: 16, outline: "none", fontFamily: "'Plus Jakarta Sans', sans-serif", boxSizing: "border-box", background: "#fff" },
  btn: { width: "100%", padding: "13px", background: "#2563EB", color: "#fff", border: "none", borderRadius: 8, fontSize: 15, fontWeight: 600, cursor: "pointer", marginTop: 4, fontFamily: "'Plus Jakarta Sans', sans-serif" },
  demoBtn: { width: "100%", padding: "12px", background: "#F3F4F6", color: "#374151", border: "1.5px solid #E5E7EB", borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: "'Plus Jakarta Sans', sans-serif" },
  divider: { textAlign: "center", color: "#9CA3AF", fontSize: 13, margin: "16px 0", position: "relative" },
  error: { color: "#EF4444", fontSize: 13, margin: "-8px 0 12px" },
  switchText: { textAlign: "center", fontSize: 13, color: "#6B7280", marginTop: 20 },
  switchLink: { color: "#2563EB", fontWeight: 600, cursor: "pointer" },
  stepRow: { display: "flex", alignItems: "center", marginBottom: 28 },
  stepDot: (active) => ({ width: 28, height: 28, borderRadius: "50%", background: active ? "#2563EB" : "#E5E7EB", color: active ? "#fff" : "#9CA3AF", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700 }),
  stepLine: (active) => ({ flex: 1, height: 2, background: active ? "#2563EB" : "#E5E7EB", margin: "0 8px" }),
  onboardRoot: { minHeight: "100vh", background: "#F8F9FB", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 40, fontFamily: "'Plus Jakarta Sans', sans-serif" },
  onboardCard: { background: "#fff", borderRadius: 20, padding: "48px", maxWidth: 480, width: "100%", boxShadow: "0 1px 3px rgba(0,0,0,0.08), 0 8px 32px rgba(0,0,0,0.08)", textAlign: "center", marginTop: 32 },
  onboardProgress: { display: "flex", gap: 8, justifyContent: "center", marginBottom: 32 },
  progressDot: (active) => ({ width: 8, height: 8, borderRadius: "50%", background: active ? "#2563EB" : "#E5E7EB" }),
  onboardIcon: { fontSize: 40, marginBottom: 20 },
  onboardTitle: { fontSize: 22, fontWeight: 700, color: "#0F1B3D", margin: "0 0 12px", letterSpacing: "-0.3px" },
  onboardDesc: { fontSize: 15, color: "#6B7280", lineHeight: 1.7, margin: "0 0 28px" },
  skipBtn: { display: "block", width: "100%", padding: "12px", background: "transparent", color: "#9CA3AF", border: "none", fontSize: 14, cursor: "pointer", marginTop: 8, fontFamily: "'Plus Jakarta Sans', sans-serif" },
  timeRow: { display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center", marginBottom: 24 },
  timeChip: { padding: "8px 16px", borderRadius: 8, border: "1.5px solid #E5E7EB", fontSize: 13, fontWeight: 500, color: "#374151", cursor: "pointer" },
  timeChipActive: { background: "#2563EB", color: "#fff", border: "1.5px solid #2563EB" },
};

Object.assign(window, { AuthPage });
