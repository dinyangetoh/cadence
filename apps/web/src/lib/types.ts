export interface Client {
  id: string;
  name: string;
  initials: string;
  aum: number;
  risk: "red" | "amber" | "green";
  lastContact: number;
  openItems: number;
  renewal: number | null;
  cadence: number;
  company: string;
  role: string;
  phone: string;
  email: string;
  commitments: Commitment[];
  interactions: Interaction[];
  lifeEvents: string[];
  notes: string;
  healthScore: number;
}

export interface Commitment {
  title: string;
  due: number; // Days from now
  status: "pending" | "overdue" | "done";
}

export interface Interaction {
  date: string;
  type: string;
  summary: string;
  sentiment: "positive" | "neutral" | "negative";
}

export interface BriefItem {
  client: string;
  clientId: string;
  aum: string;
  risk: "red" | "amber" | "green";
  message: string;
}

export interface MorningBrief {
  date: string;
  one_action: BriefItem;
  radar: BriefItem;
  flag: BriefItem;
}

export interface Integration {
  id: string;
  name: string;
  desc: string;
  logo: string;
  connected: boolean;
  popular: boolean;
  badge?: string;
}

export interface IntegrationCategory {
  category: string;
  items: Integration[];
}

export interface Advisor {
  name: string;
  initials: string;
  firm: string;
  aum_total: number;
  clients_total: number;
  brief_time: string;
}
