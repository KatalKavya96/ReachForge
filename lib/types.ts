export type NavId = "overview" | "campaigns" | "leads" | "sequences" | "inbox" | "senders" | "analytics" | "settings";

export type Campaign = {
  id: number;
  name: string;
  segment: string;
  offer: string;
  region: string;
  status: "Live" | "Draft" | "Paused";
  progress: number;
  leads: number;
  sent: number;
  replies: number;
  positive: number;
  color: string;
};

export type Lead = {
  id: number;
  name: string;
  company: string;
  title: string;
  email: string;
  score: number;
  status: "Ready" | "Researching" | "Contacted" | "Replied" | "Suppressed";
  signal: string;
  service: string;
};

export type Sender = {
  email: string;
  name: string;
  status: "Healthy" | "Warming" | "Paused";
  sent: number;
  limit: number;
  health: number;
};
