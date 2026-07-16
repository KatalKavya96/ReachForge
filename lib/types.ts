export type NavId = "overview" | "campaigns" | "leads" | "sequences" | "inbox" | "senders" | "analytics" | "settings";

export type CampaignView = {
  id: string; name: string; segment: string; offer: string; service: string; region: string; status: string; progress: number;
  leads: number; sent: number; replies: number; positive: number; meetings: number; color: string; dailyLimit: number; timezone: string; senderId: string | null;
  sequence: Array<{ id: string; position: number; delayDays: number; subject: string; body: string; approvalStatus: string; qualityWarnings: string[] }>;
};

export type LeadView = {
  id: string; name: string; firstName: string | null; lastName: string | null; company: string; title: string; email: string; country: string | null;
  region: string | null; website: string | null; score: number; status: string; signal: string; service: string; verification: string; researched: boolean; tags: string[];
};

export type SenderView = { id: string; email: string; name: string; status: string; sent: number; limit: number; health: number; pauseReason: string | null; lastSyncAt: string | null };

export type ConversationView = {
  id: string; initials: string; name: string; company: string; preview: string; receivedAt: string; tag: string; unread: boolean; subject: string; body: string;
  aiSummary: string | null; campaign: string; lead: { id: string; title: string | null; score: number | null; signal: string | null; service: string | null; location: string | null; stage: string | null };
  outbound: { subject: string; body: string; sentAt?: string } | null;
};

export type DashboardData = {
  mode: string;
  campaigns: CampaignView[];
  leads: LeadView[];
  senders: SenderView[];
  conversations: ConversationView[];
  activities: Array<{ title: string; detail: string; time: string; tone: string }>;
  totals: { leads: number; qualified: number; sent: number; replies: number; positive: number; meetings: number; suppressions: number };
  settings: { globalDailyLeadCeiling: number; hardBouncePausePercent: number; requireHumanApproval: boolean } | null;
  activation: { environmentEnabled: boolean; checklistPassed: boolean; allowed: boolean; missing: string[] };
  integrations: { google: boolean; openai: boolean; apollo: boolean; zeroBounce: boolean };
};
