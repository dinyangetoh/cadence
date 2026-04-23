import { Client, MorningBrief, IntegrationCategory, Advisor } from "./types";

export const CLIENTS: Client[] = [
  {
    id: "c1", name: "Folake Bello", initials: "FB",
    aum: 3200000, risk: "green", lastContact: 8,
    openItems: 1, renewal: null, cadence: 30,
    company: "Bello Capital Holdings", role: "Founder & CEO",
    phone: "+1 713 555 0142", email: "f.bello@bellocapital.com",
    commitments: [
      { title: "Send deployment strategy scenarios", due: 5, status: "pending" }
    ],
    interactions: [
      { date: "Apr 15, 2026", type: "Call", summary: "Sale of business closed at $4.2M. Client wants full deployment strategy by end of month.", sentiment: "positive" },
      { date: "Mar 28, 2026", type: "Meeting", summary: "Quarterly review — portfolio performing 4.2% YTD. Discussed potential business sale.", sentiment: "positive" },
      { date: "Feb 12, 2026", type: "Call", summary: "Brief check-in. Business sale negotiations ongoing.", sentiment: "neutral" },
    ],
    lifeEvents: ["Business sale closed — $4.2M proceeds", "Planning retirement in 3 years"],
    notes: "High-value, highly engaged. Referred two clients. Prefers morning calls.",
    healthScore: 92,
  },
  {
    id: "c2", name: "David Henderson", initials: "DH",
    aum: 1650000, risk: "amber", lastContact: 22,
    openItems: 1, renewal: 12, cadence: 45,
    company: "Henderson & Associates Law", role: "Managing Partner",
    phone: "+1 713 555 0218", email: "d.henderson@ha-law.com",
    commitments: [
      { title: "Send alternative investment research", due: -6, status: "overdue" }
    ],
    interactions: [
      { date: "Apr 1, 2026", type: "Meeting", summary: "Annual review prep. David asked again about alternative investment allocation — mentioned 10-15% target.", sentiment: "neutral" },
      { date: "Mar 15, 2026", type: "Call", summary: "David asked about alternative investments. Promised to send research.", sentiment: "neutral" },
    ],
    lifeEvents: ["Annual review in 12 days"],
    notes: "Annual review approaching. Research commitment 6 weeks overdue — prioritise before call.",
    healthScore: 61,
  },
  {
    id: "c3", name: "James Chen", initials: "JC",
    aum: 890000, risk: "red", lastContact: 18,
    openItems: 1, renewal: null, cadence: 30,
    company: "Chen Engineering Group", role: "Principal Engineer",
    phone: "+1 713 555 0387", email: "james.chen@ceg.com",
    commitments: [
      { title: "Send infrastructure bond analysis", due: -14, status: "overdue" }
    ],
    interactions: [
      { date: "Apr 5, 2026", type: "Call", summary: "James asked about infrastructure bonds for income stability. Committed to sending analysis.", sentiment: "neutral" },
      { date: "Mar 20, 2026", type: "Meeting", summary: "Portfolio review. Concerned about equity concentration.", sentiment: "negative" },
    ],
    lifeEvents: [],
    notes: "14-day overdue commitment eroding trust. High churn risk — act immediately.",
    healthScore: 34,
  },
  {
    id: "c4", name: "Grace Okafor", initials: "GO",
    aum: 2100000, risk: "red", lastContact: 134,
    openItems: 0, renewal: null, cadence: 60,
    company: "Okafor Family Office", role: "Principal",
    phone: "+1 713 555 0461", email: "grace@okafarfamily.com",
    commitments: [],
    interactions: [
      { date: "Dec 10, 2025", type: "Call", summary: "Year-end portfolio review. Grace pleased with performance. Discussed Amara's university plans.", sentiment: "positive" },
      { date: "Nov 5, 2025", type: "Meeting", summary: "Annual review. Strong relationship. Mentioned Amara's college applications.", sentiment: "positive" },
    ],
    lifeEvents: ["Daughter Amara starts UT Austin in 3 weeks", "Tuition planning needed"],
    notes: "134 days — highest priority. Amara's university start is the natural opening for a call.",
    healthScore: 18,
  },
  {
    id: "c5", name: "Priya Sharma", initials: "PS",
    aum: 2400000, risk: "green", lastContact: 12,
    openItems: 0, renewal: null, cadence: 30,
    company: "Sharma Ventures", role: "Managing Director",
    phone: "+1 713 555 0523", email: "priya.sharma@sharmaventures.com",
    commitments: [],
    interactions: [
      { date: "Apr 11, 2026", type: "Call", summary: "Quarterly update. Portfolio up 6.1% YTD. Client very satisfied.", sentiment: "positive" },
    ],
    lifeEvents: [],
    notes: "Strong relationship. Referral potential — has mentioned two colleagues.",
    healthScore: 88,
  },
  {
    id: "c6", name: "Emmanuel Folarin", initials: "EF",
    aum: 3800000, risk: "green", lastContact: 3,
    openItems: 0, renewal: null, cadence: 30,
    company: "Folarin Energy Ltd", role: "CEO",
    phone: "+1 713 555 0601", email: "e.folarin@folafinenergy.com",
    commitments: [],
    interactions: [
      { date: "Apr 20, 2026", type: "Meeting", summary: "In-person meeting. Confirmed expansion plans and reviewed estate planning needs.", sentiment: "positive" },
    ],
    lifeEvents: ["Estate planning review due Q3"],
    notes: "Largest AUM client. Highly engaged. Very satisfied.",
    healthScore: 96,
  },
  {
    id: "c7", name: "Robert Kwame", initials: "RK",
    aum: 780000, risk: "amber", lastContact: 45,
    openItems: 0, renewal: 28, cadence: 60,
    company: "Kwame & Partners CPA", role: "Founding Partner",
    phone: "+1 713 555 0712", email: "r.kwame@kwamiepartners.com",
    commitments: [],
    interactions: [
      { date: "Mar 9, 2026", type: "Call", summary: "Brief check-in. Robert mentioned he's been busy with tax season.", sentiment: "neutral" },
    ],
    lifeEvents: ["Renewal in 28 days"],
    notes: "Renewal approaching. No contact in 45 days. Need proactive outreach before renewal date.",
    healthScore: 55,
  },
  {
    id: "c8", name: "Linda Voss", initials: "LV",
    aum: 1800000, risk: "amber", lastContact: 31,
    openItems: 1, renewal: null, cadence: 45,
    company: "Voss Medical Group", role: "COO",
    phone: "+1 713 555 0834", email: "l.voss@vossmedical.com",
    commitments: [
      { title: "Send 529 plan options for children", due: -3, status: "overdue" }
    ],
    interactions: [
      { date: "Mar 23, 2026", type: "Meeting", summary: "Review meeting. Linda asked about 529 plan options for her two children.", sentiment: "neutral" },
    ],
    lifeEvents: ["Children education planning"],
    notes: "529 plan commitment slightly overdue.",
    healthScore: 58,
  },
  {
    id: "c9", name: "Marcus Thompson", initials: "MT",
    aum: 560000, risk: "red", lastContact: 89,
    openItems: 0, renewal: null, cadence: 45,
    company: "Thompson Logistics", role: "Owner",
    phone: "+1 713 555 0916", email: "m.thompson@thompsonlogistics.com",
    commitments: [],
    interactions: [
      { date: "Jan 25, 2026", type: "Call", summary: "Routine check-in. Marcus mentioned he's considering expansion.", sentiment: "neutral" },
    ],
    lifeEvents: [],
    notes: "89 days since contact — well past cadence. Risk of silent attrition.",
    healthScore: 22,
  },
  {
    id: "c10", name: "Sarah Mitchell", initials: "SM",
    aum: 1200000, risk: "green", lastContact: 5,
    openItems: 0, renewal: null, cadence: 30,
    company: "Mitchell Architecture", role: "Principal Architect",
    phone: "+1 713 555 1082", email: "sarah@mitchellarch.com",
    commitments: [],
    interactions: [
      { date: "Apr 18, 2026", type: "Call", summary: "Portfolio review. Client happy. Discussed tax-loss harvesting opportunities.", sentiment: "positive" },
    ],
    lifeEvents: [],
    notes: "Very engaged client. Low churn risk.",
    healthScore: 85,
  },
  {
    id: "c11", name: "Christine Balogun", initials: "CB",
    aum: 950000, risk: "amber", lastContact: 28,
    openItems: 1, renewal: null, cadence: 45,
    company: "Balogun Healthcare", role: "Medical Director",
    phone: "+1 713 555 1143", email: "c.balogun@baloguhc.com",
    commitments: [
      { title: "Send disability insurance comparison", due: -1, status: "overdue" }
    ],
    interactions: [
      { date: "Mar 26, 2026", type: "Meeting", summary: "Review meeting. Christine asked about disability insurance for the practice.", sentiment: "neutral" },
    ],
    lifeEvents: [],
    notes: "Small commitment overdue. Proactive follow-up needed.",
    healthScore: 60,
  },
  {
    id: "c12", name: "Samuel Park", initials: "SP",
    aum: 680000, risk: "red", lastContact: 67,
    openItems: 0, renewal: null, cadence: 45,
    company: "Park Technology Solutions", role: "Founder",
    phone: "+1 713 555 1224", email: "samuel@parktech.io",
    commitments: [],
    interactions: [
      { date: "Feb 16, 2026", type: "Call", summary: "Portfolio check-in. Samuel mentioned he's considering cashing out some positions.", sentiment: "negative" },
    ],
    lifeEvents: [],
    notes: "67 days silence. Negative sentiment in last call. Churn risk — needs immediate attention.",
    healthScore: 28,
  },
];

export const MORNING_BRIEF: MorningBrief = {
  date: "Thursday, April 23, 2026",
  one_action: {
    client: "Grace Okafor",
    clientId: "c4",
    aum: "$2.1M",
    risk: "red",
    message: "134 days since your last meaningful conversation. Amara starts UT Austin in 3 weeks. This is your natural opening — tuition planning and liquidity strategy. Call this morning."
  },
  radar: {
    client: "David Henderson",
    clientId: "c2",
    aum: "$1.65M",
    risk: "amber",
    message: "Annual review in 12 days. David asked about alternative investments 6 weeks ago. You promised research. Prepare a position before you get on that call."
  },
  flag: {
    client: "James Chen",
    clientId: "c3",
    aum: "$890K",
    risk: "red",
    message: "You told James you'd send the infrastructure bond analysis 14 days ago. He hasn't mentioned it. He noticed. Send it today."
  }
};

export const INTEGRATIONS: IntegrationCategory[] = [
  {
    category: "CRM",
    items: [
      { id: "redtail", name: "Redtail CRM", desc: "Sync client records and contact history", logo: "RT", connected: false, popular: true },
      { id: "wealthbox", name: "Wealthbox", desc: "Two-way client data and activity sync", logo: "WB", connected: false, popular: true },
      { id: "salesforce", name: "Salesforce Financial Services", desc: "Enterprise CRM sync for larger RIAs", logo: "SF", connected: false, popular: false },
      { id: "practifi", name: "Practifi", desc: "RIA-focused CRM integration", logo: "PF", connected: false, popular: false },
    ]
  },
  {
    category: "Calendar & Communication",
    items: [
      { id: "gcal", name: "Google Calendar", desc: "Auto-log meetings and prompt voice notes post-call", logo: "GC", connected: true, popular: true },
      { id: "outlook", name: "Microsoft Outlook", desc: "Calendar sync and email signal detection", logo: "OL", connected: false, popular: true },
      { id: "zoom", name: "Zoom", desc: "Auto-detect client meetings and trigger follow-up prompts", logo: "ZM", connected: false, popular: false },
      { id: "teams", name: "Microsoft Teams", desc: "Meeting detection and voice note triggers", logo: "TE", connected: false, popular: false },
    ]
  },
  {
    category: "Messaging",
    items: [
      { id: "telegram", name: "Telegram", desc: "Primary voice note and AI chat interface", logo: "TG", connected: true, popular: true },
      { id: "whatsapp", name: "WhatsApp Business", desc: "Alternative interface for WhatsApp-first markets", logo: "WA", connected: false, popular: false, badge: "Coming Soon" },
      { id: "slack", name: "Slack", desc: "Daily brief and nudge delivery via Slack", logo: "SL", connected: false, popular: false, badge: "Coming Soon" },
    ]
  },
  {
    category: "Portfolio & Custodian",
    items: [
      { id: "schwab", name: "Charles Schwab Advisor", desc: "Pull AUM data and account movements automatically", logo: "CS", connected: false, popular: true },
      { id: "fidelity", name: "Fidelity Investments", desc: "Account data and activity sync", logo: "FI", connected: false, popular: true },
      { id: "tdameritrade", name: "Orion Portfolio Solutions", desc: "Portfolio data and performance reporting", logo: "OR", connected: false, popular: false },
      { id: "riskalyze", name: "Riskalyze / Nitrogen", desc: "Risk profile sync for relationship context", logo: "RZ", connected: false, popular: false },
    ]
  },
  {
    category: "Document & Email",
    items: [
      { id: "gmail", name: "Gmail", desc: "Read-only: detect client emails, update contact dates", logo: "GM", connected: false, popular: true, badge: "Coming Soon" },
      { id: "gdrive", name: "Google Drive", desc: "Attach documents to client profiles", logo: "GD", connected: false, popular: false },
      { id: "docusign", name: "DocuSign", desc: "Track document signatures as interaction signals", logo: "DS", connected: false, popular: false },
    ]
  },
  {
    category: "Compliance & Reporting",
    items: [
      { id: "oranj", name: "Oranj / Riskalyze Compliance", desc: "Log interactions for compliance reporting", logo: "CL", connected: false, popular: false, badge: "Coming Soon" },
      { id: "advyzon", name: "Advyzon", desc: "Portfolio reporting and client portal sync", logo: "AV", connected: false, popular: false },
    ]
  }
];

export const ADVISOR: Advisor = {
  name: "Michael Adeyemi",
  initials: "MA",
  firm: "Adeyemi Wealth Partners",
  aum_total: 19810000,
  clients_total: 12,
  brief_time: "07:30",
};
