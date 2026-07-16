import type { Campaign, Lead, Sender } from "./types";

export const campaigns: Campaign[] = [
  { id: 1, name: "India · Website refresh", segment: "D2C & hospitality", offer: "Free homepage teardown", region: "India", status: "Live", progress: 72, leads: 438, sent: 316, replies: 34, positive: 13, color: "violet" },
  { id: 2, name: "Operations automation", segment: "Service businesses", offer: "Workflow opportunity map", region: "India", status: "Live", progress: 48, leads: 320, sent: 154, replies: 21, positive: 9, color: "cyan" },
  { id: 3, name: "AI support agent", segment: "SaaS & e-commerce", offer: "AI support readiness audit", region: "India", status: "Draft", progress: 15, leads: 186, sent: 0, replies: 0, positive: 0, color: "amber" },
  { id: 4, name: "Startup MVP studio", segment: "Seed-stage founders", offer: "Technical scope in 48 hours", region: "Global", status: "Paused", progress: 36, leads: 214, sent: 77, replies: 8, positive: 3, color: "rose" },
];

export const leads: Lead[] = [
  { id: 1, name: "Aarav Mehta", company: "Northstar Stays", title: "Founder", email: "aarav@northstar.example", score: 94, status: "Ready", signal: "Booking flow loses mobile users", service: "Web experience" },
  { id: 2, name: "Diya Kapoor", company: "Veda Organics", title: "Growth Head", email: "diya@veda.example", score: 91, status: "Researching", signal: "Recently expanded product catalogue", service: "E-commerce" },
  { id: 3, name: "Rohan Iyer", company: "KiteLedger", title: "Co-founder", email: "rohan@kiteledger.example", score: 89, status: "Contacted", signal: "Hiring first product engineer", service: "MVP development" },
  { id: 4, name: "Ananya Bose", company: "Hearth & Hue", title: "Director", email: "ananya@hearth.example", score: 86, status: "Replied", signal: "Manual WhatsApp lead qualification", service: "AI agent" },
  { id: 5, name: "Kabir Singh", company: "UrbanNest PG", title: "Owner", email: "kabir@urbannest.example", score: 84, status: "Ready", signal: "Managing three locations manually", service: "Custom software" },
];

export const senders: Sender[] = [
  { email: "kavya@reach.example", name: "Kavya", status: "Healthy", sent: 28, limit: 35, health: 96 },
  { email: "growth@reach.example", name: "Growth desk", status: "Healthy", sent: 25, limit: 35, health: 94 },
  { email: "partnerships@reach.example", name: "Partnerships", status: "Warming", sent: 12, limit: 20, health: 89 },
  { email: "hello@reach.example", name: "Studio", status: "Paused", sent: 0, limit: 25, health: 72 },
];

export const activity = [
  { title: "Positive reply from Hearth & Hue", detail: "Interested in the AI qualification concept", time: "4 min", tone: "positive" },
  { title: "Campaign safety check passed", detail: "Website refresh · bounce risk 0.7%", time: "18 min", tone: "info" },
  { title: "42 leads enriched", detail: "D2C founders · Bengaluru and Delhi", time: "31 min", tone: "neutral" },
  { title: "Sender automatically slowed", detail: "partnerships@reach.example · warming policy", time: "1 hr", tone: "warning" },
];
