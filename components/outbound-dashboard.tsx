"use client";

import {
  Activity, ArrowRight, BarChart3, Bell, Bot, Check, ChevronDown, CircleHelp, Clock3,
  Database, FileUp, Filter, Flame, Gauge, Globe2, Inbox, LayoutDashboard, ListChecks,
  Mail, Menu, MessageSquareReply, MoreHorizontal, Pause, Play, Plus, RefreshCw, Rocket,
  Search, Send, Settings, ShieldCheck, Sparkles, Target, TrendingUp, Users, WandSparkles, X,
  Zap,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { activity, campaigns as initialCampaigns, leads as initialLeads, senders } from "@/lib/demo-data";
import type { Campaign, Lead, NavId } from "@/lib/types";

const nav: { id: NavId; label: string; icon: typeof Activity }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "campaigns", label: "Campaigns", icon: Rocket },
  { id: "leads", label: "Leads", icon: Users },
  { id: "sequences", label: "Sequences", icon: ListChecks },
  { id: "inbox", label: "Unified inbox", icon: Inbox },
  { id: "senders", label: "Sender health", icon: Gauge },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "settings", label: "Settings", icon: Settings },
];

const pageTitle: Record<NavId, { eyebrow: string; title: string; description: string }> = {
  overview: { eyebrow: "Command centre", title: "Good afternoon, Kavya", description: "Your outbound system is healthy. Three conversations need attention." },
  campaigns: { eyebrow: "Outbound motion", title: "Campaigns", description: "Build focused offers for one audience and one valuable outcome at a time." },
  leads: { eyebrow: "Qualification workspace", title: "Lead intelligence", description: "Research, score, verify, and route every account before it enters a sequence." },
  sequences: { eyebrow: "Conversation design", title: "Sequences", description: "Create short, relevant follow-ups that stop the moment a person replies." },
  inbox: { eyebrow: "Every reply in one place", title: "Unified inbox", description: "Prioritize positive replies and keep human judgment in the closing loop." },
  senders: { eyebrow: "Deliverability infrastructure", title: "Sender health", description: "Control daily load, reputation signals, and automatic safety pauses." },
  analytics: { eyebrow: "Revenue intelligence", title: "Analytics", description: "Measure positive conversations and meetings—not vanity metrics." },
  settings: { eyebrow: "System controls", title: "Settings & safety", description: "Configure integrations, global limits, compliance, and live-send permissions." },
};

function MetricCard({ label, value, change, icon: Icon, tone }: { label: string; value: string; change: string; icon: typeof Activity; tone: string }) {
  return (
    <article className="metric-card">
      <div className={`metric-icon ${tone}`}><Icon size={19} /></div>
      <div className="metric-copy"><span>{label}</span><strong>{value}</strong></div>
      <span className="metric-change">{change}</span>
    </article>
  );
}

function StatusPill({ status }: { status: string }) {
  return <span className={`status-pill status-${status.toLowerCase().replace(/\s/g, "-")}`}><i />{status}</span>;
}

function CampaignRow({ campaign, compact = false }: { campaign: Campaign; compact?: boolean }) {
  return (
    <div className={`campaign-row ${compact ? "compact" : ""}`}>
      <div className={`campaign-mark ${campaign.color}`}><Target size={18} /></div>
      <div className="campaign-name"><strong>{campaign.name}</strong><span>{campaign.segment} · {campaign.region}</span></div>
      {!compact && <div className="campaign-offer"><span>Offer</span><strong>{campaign.offer}</strong></div>}
      <div className="campaign-progress"><div><span>{campaign.sent} sent</span><b>{campaign.progress}%</b></div><div className="progress"><i style={{ width: `${campaign.progress}%` }} /></div></div>
      <div className="campaign-stat"><strong>{campaign.replies}</strong><span>replies</span></div>
      <div className="campaign-stat positive"><strong>{campaign.positive}</strong><span>positive</span></div>
      <StatusPill status={campaign.status} />
      <button className="icon-button ghost" aria-label={`Options for ${campaign.name}`}><MoreHorizontal size={18} /></button>
    </div>
  );
}

function Overview({ setPage }: { setPage: (page: NavId) => void }) {
  return <>
    <section className="metrics-grid">
      <MetricCard label="Qualified leads" value="1,158" change="+18.4%" icon={Target} tone="purple" />
      <MetricCard label="Sent this week" value="1,024" change="84% capacity" icon={Send} tone="blue" />
      <MetricCard label="Positive replies" value="47" change="+11 this week" icon={MessageSquareReply} tone="green" />
      <MetricCard label="Meetings booked" value="18" change="38% of positives" icon={TrendingUp} tone="orange" />
    </section>

    <section className="overview-grid">
      <div className="panel campaign-panel">
        <div className="panel-heading"><div><span className="section-kicker">Live operations</span><h2>Campaign command centre</h2></div><button className="text-button" onClick={() => setPage("campaigns")}>View all <ArrowRight size={16} /></button></div>
        <div className="campaign-list">{initialCampaigns.slice(0, 3).map((campaign) => <CampaignRow key={campaign.id} campaign={campaign} compact />)}</div>
      </div>
      <div className="panel attention-panel">
        <div className="panel-heading"><div><span className="section-kicker">AI triage</span><h2>Needs attention</h2></div><span className="count-badge">3</span></div>
        <div className="attention-card"><span className="avatar purple">AB</span><div><strong>Ananya replied positively</strong><p>Asked if an AI lead agent can work with WhatsApp.</p><button onClick={() => setPage("inbox")}>Open conversation <ArrowRight size={14} /></button></div></div>
        <div className="attention-card"><span className="avatar amber"><ShieldCheck size={17} /></span><div><strong>One sender is warming</strong><p>Capacity is limited until reputation stabilizes.</p><button onClick={() => setPage("senders")}>Review senders <ArrowRight size={14} /></button></div></div>
      </div>
    </section>

    <section className="overview-grid lower">
      <div className="panel">
        <div className="panel-heading"><div><span className="section-kicker">Momentum</span><h2>Pipeline movement</h2></div><span className="period-control">Last 7 days <ChevronDown size={14} /></span></div>
        <div className="pipeline-chart">
          {[42, 58, 51, 73, 64, 82, 91].map((height, index) => <div className="bar-column" key={height + index}><div className="bar-track"><i style={{ height: `${height}%` }} /></div><span>{["Thu", "Fri", "Sat", "Sun", "Mon", "Tue", "Wed"][index]}</span></div>)}
        </div>
        <div className="chart-legend"><span><i className="legend-purple" />Positive conversations</span><strong>+24.8% <small>vs last week</small></strong></div>
      </div>
      <div className="panel">
        <div className="panel-heading"><div><span className="section-kicker">System activity</span><h2>Recent events</h2></div><Activity size={18} className="muted-icon" /></div>
        <div className="activity-list">{activity.map((item) => <div className="activity-item" key={item.title}><i className={`activity-dot ${item.tone}`} /><div><strong>{item.title}</strong><span>{item.detail}</span></div><time>{item.time}</time></div>)}</div>
      </div>
    </section>
  </>;
}

function CampaignsView({ onNew }: { onNew: () => void }) {
  const [campaigns, setCampaigns] = useState(initialCampaigns);
  const toggle = (id: number) => setCampaigns((current) => current.map((campaign) => campaign.id === id ? { ...campaign, status: campaign.status === "Live" ? ("Paused" as const) : ("Live" as const) } : campaign));
  return <>
    <section className="campaign-hero">
      <div><span className="hero-badge"><Sparkles size={14} /> Focus beats volume</span><h2>One segment. One signal.<br />One compelling reason to reply.</h2><p>ReachForge researches the company before it writes the message, and it prevents the same lead from entering competing campaigns.</p></div>
      <button className="primary-button large" onClick={onNew}><Plus size={18} /> New campaign</button>
    </section>
    <div className="tab-row"><button className="active">All campaigns <span>4</span></button><button>Live <span>2</span></button><button>Drafts <span>1</span></button><button>Paused <span>1</span></button></div>
    <section className="campaign-card-grid">
      {campaigns.map((campaign) => <article className="campaign-card" key={campaign.id}>
        <div className="campaign-card-top"><div className={`campaign-mark large ${campaign.color}`}><Target size={21} /></div><StatusPill status={campaign.status} /><button className="icon-button ghost"><MoreHorizontal size={18} /></button></div>
        <h3>{campaign.name}</h3><p>{campaign.segment} · {campaign.region}</p>
        <div className="offer-box"><span>Offer</span><strong>{campaign.offer}</strong></div>
        <div className="mini-stats"><div><strong>{campaign.leads}</strong><span>Leads</span></div><div><strong>{campaign.sent}</strong><span>Sent</span></div><div><strong>{campaign.replies}</strong><span>Replies</span></div><div><strong>{campaign.positive}</strong><span>Positive</span></div></div>
        <div className="progress labeled"><div><i style={{ width: `${campaign.progress}%` }} /></div><span>{campaign.progress}% processed</span></div>
        <div className="campaign-actions"><button className="secondary-button"><WandSparkles size={15} /> Edit campaign</button><button className="icon-button bordered" onClick={() => toggle(campaign.id)}>{campaign.status === "Live" ? <Pause size={16} /> : <Play size={16} />}</button></div>
      </article>)}
    </section>
  </>;
}

function LeadsView({ leads, onImport }: { leads: Lead[]; onImport: () => void }) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => leads.filter((lead) => `${lead.name} ${lead.company} ${lead.email} ${lead.service}`.toLowerCase().includes(query.toLowerCase())), [leads, query]);
  return <>
    <section className="toolbar-panel">
      <div className="search-field"><Search size={17} /><input placeholder="Search leads, companies, or signals…" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
      <button className="secondary-button"><Filter size={16} /> Filters <span className="small-count">3</span></button>
      <button className="secondary-button"><RefreshCw size={16} /> Enrich selected</button>
      <button className="primary-button" onClick={onImport}><FileUp size={17} /> Import CSV</button>
    </section>
    <section className="lead-summary">
      <div><Database size={18} /><span><strong>{leads.length + 1153}</strong> total leads</span></div><div><ShieldCheck size={18} /><span><strong>98.2%</strong> verified</span></div><div><Target size={18} /><span><strong>326</strong> ready for review</span></div><div><Globe2 size={18} /><span><strong>India</strong> primary region</span></div>
    </section>
    <section className="panel table-panel">
      <div className="table-wrap"><table><thead><tr><th><input type="checkbox" aria-label="Select all leads" /></th><th>Lead</th><th>Fit</th><th>Opportunity signal</th><th>Best service</th><th>Status</th><th /></tr></thead>
        <tbody>{filtered.map((lead) => <tr key={lead.id}><td><input type="checkbox" aria-label={`Select ${lead.name}`} /></td><td><div className="person-cell"><span className="avatar small">{lead.name.split(" ").map((word) => word[0]).join("")}</span><div><strong>{lead.name}</strong><span>{lead.title} · {lead.company}</span><small>{lead.email}</small></div></div></td><td><span className={`score score-${lead.score > 90 ? "high" : "good"}`}>{lead.score}</span></td><td><span className="signal-copy"><Zap size={14} />{lead.signal}</span></td><td>{lead.service}</td><td><StatusPill status={lead.status} /></td><td><button className="icon-button ghost"><MoreHorizontal size={17} /></button></td></tr>)}</tbody>
      </table></div>
    </section>
  </>;
}

function SequencesView() {
  const [selected, setSelected] = useState(0);
  const steps = [
    { day: "Day 1", title: "Relevant observation", note: "Specific signal + outcome + low-friction question", rate: "11.8% reply" },
    { day: "Day 3", title: "Useful follow-up", note: "Add one concrete idea, not a generic reminder", rate: "5.2% reply" },
    { day: "Day 7", title: "Proof and clarity", note: "Relevant capability + direct next step", rate: "3.1% reply" },
    { day: "Day 12", title: "Close the loop", note: "Respectful final message; suppress after send", rate: "1.4% reply" },
  ];
  return <section className="sequence-layout">
    <div className="panel sequence-list-panel"><div className="panel-heading"><div><span className="section-kicker">Website refresh</span><h2>4-step sequence</h2></div><button className="icon-button bordered"><Plus size={17} /></button></div>
      <div className="sequence-steps">{steps.map((step, index) => <button className={`sequence-step ${selected === index ? "active" : ""}`} key={step.day} onClick={() => setSelected(index)}><span className="step-number">{index + 1}</span><div><span>{step.day}</span><strong>{step.title}</strong><small>{step.note}</small></div><em>{step.rate}</em></button>)}</div>
      <div className="sequence-rule"><ShieldCheck size={18} /><div><strong>Reply protection is on</strong><span>All remaining steps stop after any reply.</span></div></div>
    </div>
    <div className="panel email-editor"><div className="editor-top"><div><span className="section-kicker">Step {selected + 1} · {steps[selected].day}</span><h2>{steps[selected].title}</h2></div><button className="secondary-button"><Sparkles size={16} /> Generate variants</button></div>
      <label>Subject<input defaultValue={selected === 0 ? "A small idea for {{company}}" : `Re: idea for {{company}}`} /></label>
      <label>Email body<textarea defaultValue={selected === 0 ? "Hi {{first_name}},\n\nI came across {{company}} and noticed {{research_signal}}.\n\nWe help {{segment}} teams {{desired_outcome}}. I mapped one specific improvement for {{company}} and can send it over—no generic pitch deck.\n\nWorth sharing?\n\nBest,\nKavya" : "Hi {{first_name}},\n\nOne thought I should have added: {{value_add}}.\n\nIf improving {{desired_outcome}} is currently relevant, I can send the short breakdown here.\n\nBest,\nKavya"} /></label>
      <div className="token-row"><span>Insert:</span>{["first_name", "company", "research_signal", "desired_outcome"].map((token) => <button key={token}>{`{{${token}}}`}</button>)}</div>
      <div className="quality-row"><div><Check size={15} /> 82 words</div><div><Check size={15} /> One question</div><div><Check size={15} /> No fabricated claims</div></div>
      <div className="editor-actions"><button className="secondary-button">Send test</button><button className="primary-button"><Check size={16} /> Save step</button></div>
    </div>
  </section>;
}

function InboxView() {
  const conversations = [
    { initials: "AB", name: "Ananya Bose", company: "Hearth & Hue", preview: "Yes, this is relevant. Can it work with our WhatsApp…", time: "4m", tag: "Interested", active: true },
    { initials: "RI", name: "Rohan Iyer", company: "KiteLedger", preview: "Could you send a short scope before we schedule?", time: "32m", tag: "Question" },
    { initials: "NM", name: "Neha Malik", company: "Aster Clinics", preview: "Please speak with our operations lead, Arjun.", time: "2h", tag: "Referral" },
    { initials: "AS", name: "Aman Shah", company: "CorePeak", preview: "Not a priority this quarter, thanks.", time: "4h", tag: "Not now" },
  ];
  return <section className="inbox-layout">
    <div className="panel conversation-list"><div className="inbox-search"><Search size={16} /><input placeholder="Search conversations" /></div><div className="inbox-tabs"><button className="active">Priority <span>3</span></button><button>All</button><button>Unread <span>7</span></button></div>
      {conversations.map((item) => <button className={`conversation-item ${item.active ? "active" : ""}`} key={item.name}><span className="avatar">{item.initials}</span><div><strong>{item.name}<time>{item.time}</time></strong><span>{item.company}</span><p>{item.preview}</p><em className={`reply-tag ${item.tag.toLowerCase().replace(" ", "-")}`}>{item.tag}</em></div></button>)}
    </div>
    <div className="panel thread-panel"><div className="thread-header"><div className="thread-person"><span className="avatar purple">AB</span><div><h3>Ananya Bose</h3><span>Director at Hearth & Hue · AI agent campaign</span></div></div><div><button className="secondary-button">Mark as meeting</button><button className="icon-button bordered"><MoreHorizontal size={18} /></button></div></div>
      <div className="contact-context"><Sparkles size={16} /><span><strong>AI summary:</strong> Interested in WhatsApp lead qualification. Wants to know integration scope and human handoff behavior.</span></div>
      <div className="messages"><div className="message sent"><span>You · Today, 10:14</span><p>Hi Ananya, I noticed Hearth & Hue appears to handle product enquiries primarily through WhatsApp. We help teams qualify repetitive enquiries while keeping high-intent conversations human. I mapped a lightweight flow for your catalogue—worth sending?</p></div><div className="message received"><span>Ananya · Today, 11:02</span><p>Yes, this is relevant. Can it work with our existing WhatsApp number, and can a person take over whenever needed?</p></div></div>
      <div className="reply-composer"><div className="composer-tools"><button><Sparkles size={15} /> Draft with AI</button><button>Insert booking link</button></div><textarea defaultValue="Hi Ananya, yes—both are possible. The agent can qualify common enquiries on your existing WhatsApp setup and hand a conversation to your team based on intent, keywords, or customer request.\n\nI’ll send the proposed flow and integration requirements. Would a 20-minute walkthrough tomorrow or Friday be useful?" /><div><span>Human approval required</span><button className="primary-button"><Send size={16} /> Send reply</button></div></div>
    </div>
    <aside className="panel contact-panel"><span className="avatar giant purple">AB</span><h3>Ananya Bose</h3><p>Director · Hearth & Hue</p><div className="contact-score"><span>Fit score</span><strong>86</strong></div><dl><div><dt>Opportunity</dt><dd>Manual WhatsApp qualification</dd></div><div><dt>Best service</dt><dd>AI lead agent</dd></div><div><dt>Location</dt><dd>Jaipur, India</dd></div><div><dt>Stage</dt><dd><StatusPill status="Interested" /></dd></div></dl><button className="secondary-button full">View complete research</button></aside>
  </section>;
}

function SendersView() {
  const [live, setLive] = useState(true);
  return <>
    <section className="metrics-grid three"><MetricCard label="Connected senders" value="4" change="3 available" icon={Mail} tone="purple" /><MetricCard label="Safe capacity today" value="115" change="65 sent" icon={Gauge} tone="blue" /><MetricCard label="Average health" value="87.8" change="Good standing" icon={ShieldCheck} tone="green" /></section>
    <section className="sender-grid">{senders.map((sender) => <article className="panel sender-card" key={sender.email}><div className="sender-top"><span className="mailbox-icon"><Mail size={20} /></span><StatusPill status={sender.status} /></div><h3>{sender.name}</h3><p>{sender.email}</p><div className="health-ring" style={{ "--health": `${sender.health * 3.6}deg` } as React.CSSProperties}><span><strong>{sender.health}</strong><small>health</small></span></div><div className="sender-capacity"><div><span>Today&apos;s capacity</span><strong>{sender.sent} / {sender.limit}</strong></div><div className="progress"><i style={{ width: `${(sender.sent / sender.limit) * 100}%` }} /></div></div><div className="sender-foot"><span>SPF <Check size={13} /></span><span>DKIM <Check size={13} /></span><span>DMARC <Check size={13} /></span></div></article>)}</section>
    <section className="panel safety-banner"><div className="safety-icon"><ShieldCheck size={24} /></div><div><h3>Automatic deliverability protection</h3><p>ReachForge slows or pauses a sender when bounce, complaint, or authentication signals cross your safety thresholds.</p></div><button className={`switch ${live ? "on" : ""}`} onClick={() => setLive(!live)} aria-label="Toggle automatic deliverability protection"><i /></button></section>
  </>;
}

function AnalyticsView() {
  const bars = [38, 52, 45, 71, 62, 78, 65, 84, 74, 91, 86, 96];
  return <>
    <section className="metrics-grid"><MetricCard label="Positive reply rate" value="4.6%" change="+0.8 pts" icon={TrendingUp} tone="green" /><MetricCard label="Meeting rate" value="1.8%" change="18 meetings" icon={Target} tone="purple" /><MetricCard label="Bounce rate" value="0.7%" change="Within target" icon={ShieldCheck} tone="blue" /><MetricCard label="Pipeline influenced" value="₹8.4L" change="Estimated" icon={Flame} tone="orange" /></section>
    <section className="analytics-grid"><div className="panel analytics-chart"><div className="panel-heading"><div><span className="section-kicker">Primary outcome</span><h2>Positive conversations</h2></div><span className="period-control">Last 30 days <ChevronDown size={14} /></span></div><div className="large-bar-chart">{bars.map((height, index) => <div key={index}><i style={{ height: `${height}%` }} /><span>{index % 2 === 0 ? `${index + 1} Jul` : ""}</span></div>)}</div></div>
      <div className="panel funnel-panel"><div className="panel-heading"><div><span className="section-kicker">Conversion</span><h2>Campaign funnel</h2></div></div>{[["Qualified leads", "1,158", 100], ["Delivered", "1,017", 88], ["Replies", "113", 52], ["Positive", "47", 31], ["Meetings", "18", 18]].map(([label, value, width]) => <div className="funnel-row" key={String(label)}><div><span>{label}</span><strong>{value}</strong></div><div><i style={{ width: `${width}%` }} /></div></div>)}</div></section>
    <section className="panel table-panel"><div className="panel-heading padded"><div><span className="section-kicker">Comparison</span><h2>Campaign performance</h2></div><button className="text-button">Export report <ArrowRight size={15} /></button></div><div className="table-wrap"><table><thead><tr><th>Campaign</th><th>Delivered</th><th>Reply rate</th><th>Positive rate</th><th>Meetings</th><th>Signal</th></tr></thead><tbody>{initialCampaigns.map((campaign) => <tr key={campaign.id}><td><strong>{campaign.name}</strong><small>{campaign.segment}</small></td><td>{campaign.sent || "—"}</td><td>{campaign.sent ? `${((campaign.replies / campaign.sent) * 100).toFixed(1)}%` : "—"}</td><td>{campaign.sent ? `${((campaign.positive / campaign.sent) * 100).toFixed(1)}%` : "—"}</td><td>{Math.floor(campaign.positive * .4)}</td><td><span className="trend-up">↗ Healthy</span></td></tr>)}</tbody></table></div></section>
  </>;
}

function SettingsView() {
  const [live, setLive] = useState(false);
  const integrations = [{ name: "Google Workspace", detail: "Sender accounts and reply sync", icon: Mail, connected: false }, { name: "OpenAI", detail: "Research synthesis and email drafting", icon: Bot, connected: false }, { name: "Lead provider", detail: "Licensed B2B company and contact data", icon: Database, connected: false }, { name: "Email verification", detail: "Mailbox validity and bounce-risk checks", icon: ShieldCheck, connected: false }];
  return <section className="settings-grid">
    <div className="panel settings-section"><div className="panel-heading"><div><span className="section-kicker">Connections</span><h2>Integrations</h2></div></div><div className="integration-list">{integrations.map(({ name, detail, icon: Icon, connected }) => <div className="integration-item" key={name}><span><Icon size={20} /></span><div><strong>{name}</strong><p>{detail}</p></div><button className="secondary-button">{connected ? "Manage" : "Connect"}</button></div>)}</div></div>
    <div className="panel settings-section"><div className="panel-heading"><div><span className="section-kicker">Guardrails</span><h2>Global sending safety</h2></div></div><label className="setting-row"><div><strong>Daily new-lead ceiling</strong><span>Across every campaign and sender</span></div><input type="number" defaultValue="500" /></label><label className="setting-row"><div><strong>Pause above bounce rate</strong><span>Evaluated per sender and campaign</span></div><div className="suffix-input"><input type="number" defaultValue="2" /><span>%</span></div></label><label className="setting-row"><div><strong>Require lead verification</strong><span>Unverified emails cannot be enrolled</span></div><button className="switch on"><i /></button></label><label className="setting-row"><div><strong>Require human approval</strong><span>Review first-touch messages before queueing</span></div><button className="switch on"><i /></button></label></div>
    <div className="panel settings-section full-width"><div className="live-send-control"><span className="safety-icon danger"><Flame size={22} /></span><div><strong>Live sending</strong><p>Keep locked until sender authentication, unsubscribe processing, suppression, verification, and queue monitoring have all passed production checks.</p></div><button className={`switch ${live ? "on danger" : ""}`} onClick={() => setLive(!live)}><i /></button></div>{live && <div className="warning-box"><CircleHelp size={18} /><span>This interface cannot override the server environment lock. Set <code>ENABLE_LIVE_SEND=true</code> only after completing the deployment checklist.</span></div>}</div>
  </section>;
}

function NewCampaignModal({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(1);
  return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><div className="modal"><div className="modal-heading"><div><span className="section-kicker">New outbound motion</span><h2>Create campaign</h2></div><button className="icon-button ghost" onClick={onClose}><X size={20} /></button></div><div className="modal-steps">{["Audience", "Offer", "Sequence", "Review"].map((label, index) => <div className={step >= index + 1 ? "active" : ""} key={label}><span>{step > index + 1 ? <Check size={14} /> : index + 1}</span><strong>{label}</strong></div>)}</div>
      <div className="modal-content"><label>Campaign name<input placeholder="e.g. India · Website refresh" /></label><div className="form-grid"><label>Primary region<select defaultValue="India"><option>India</option><option>North America</option><option>United Kingdom</option><option>Global</option></select></label><label>Service focus<select defaultValue="Web experience"><option>Web experience</option><option>Mobile app</option><option>AI agent</option><option>Custom software</option><option>Design & video</option></select></label></div><label>Ideal customer profile<textarea placeholder="D2C brands in India with 10–100 employees, an active catalogue, and a visibly dated or slow mobile experience." /></label><div className="ai-suggestion"><Sparkles size={18} /><div><strong>Campaign intelligence will verify</strong><span>Company fit, contact relevance, email validity, duplicate enrollment, suppression status, and a real opportunity signal.</span></div></div></div>
      <div className="modal-actions"><button className="secondary-button" onClick={onClose}>Save as draft</button><button className="primary-button" onClick={() => step < 4 ? setStep(step + 1) : onClose()}>{step < 4 ? "Continue" : "Create draft"} <ArrowRight size={16} /></button></div></div></div>;
}

export function OutboundDashboard() {
  const [page, setPage] = useState<NavId>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [campaignModal, setCampaignModal] = useState(false);
  const [leadData, setLeadData] = useState(initialLeads);
  const [toast, setToast] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const title = pageTitle[page];

  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 3200); };
  const selectPage = (next: NavId) => { setPage(next); setSidebarOpen(false); };
  const importCsv = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const lines = String(reader.result || "").split(/\r?\n/).filter(Boolean);
      const headers = lines[0]?.split(",").map((value) => value.trim().toLowerCase()) || [];
      const emailIndex = headers.findIndex((value) => value === "email");
      const nameIndex = headers.findIndex((value) => value === "name" || value === "first_name");
      const companyIndex = headers.findIndex((value) => value === "company");
      if (emailIndex < 0) return notify("CSV must contain an email column.");
      const imported: Lead[] = lines.slice(1).map<Lead>((line, index) => {
        const cells = line.split(",").map((value) => value.trim());
        return { id: Date.now() + index, name: cells[nameIndex] || "Unknown contact", company: cells[companyIndex] || "Unknown company", title: "Imported lead", email: cells[emailIndex], score: 70, status: "Researching", signal: "Research pending", service: "To be classified" };
      }).filter((lead) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email));
      setLeadData((current) => [...imported, ...current]);
      notify(`${imported.length} valid leads imported for research.`);
    };
    reader.readAsText(file);
  };

  return <div className="app-shell">
    <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
      <div className="brand"><span className="brand-mark"><Flame size={20} /></span><div><strong>ReachForge</strong><small>OUTBOUND OS</small></div><button className="mobile-close" onClick={() => setSidebarOpen(false)}><X size={18} /></button></div>
      <nav>{nav.slice(0, 6).map(({ id, label, icon: Icon }) => <button key={id} className={page === id ? "active" : ""} onClick={() => selectPage(id)}><Icon size={18} /><span>{label}</span>{id === "inbox" && <em>7</em>}</button>)}</nav>
      <div className="nav-label">Intelligence</div><nav>{nav.slice(6).map(({ id, label, icon: Icon }) => <button key={id} className={page === id ? "active" : ""} onClick={() => selectPage(id)}><Icon size={18} /><span>{label}</span></button>)}</nav>
      <div className="sidebar-health"><div><span><ShieldCheck size={16} /> System health</span><strong>Healthy</strong></div><div className="health-line"><i /></div><p>Live sending is safely locked.</p></div>
      <div className="profile"><span className="avatar purple">KK</span><div><strong>Kavya Katal</strong><span>Administrator</span></div><MoreHorizontal size={17} /></div>
    </aside>

    {sidebarOpen && <div className="sidebar-scrim" onClick={() => setSidebarOpen(false)} />}
    <main>
      <header className="topbar"><button className="mobile-menu" onClick={() => setSidebarOpen(true)}><Menu size={21} /></button><div className="global-search"><Search size={17} /><input placeholder="Search campaigns, leads, replies…" /><kbd>⌘ K</kbd></div><div className="topbar-actions"><button className="icon-button"><CircleHelp size={18} /></button><button className="icon-button notification"><Bell size={18} /><i /></button><button className="primary-button" onClick={() => setCampaignModal(true)}><Plus size={17} /> New campaign</button></div></header>
      <div className="content"><div className="page-heading"><div><span className="eyebrow">{title.eyebrow}</span><h1>{title.title}</h1><p>{title.description}</p></div><div className="page-heading-actions"><span className="safe-mode"><ShieldCheck size={15} /> Safe mode</span><button className="secondary-button"><Clock3 size={16} /> Last 30 days <ChevronDown size={14} /></button></div></div>
        {page === "overview" && <Overview setPage={selectPage} />}
        {page === "campaigns" && <CampaignsView onNew={() => setCampaignModal(true)} />}
        {page === "leads" && <LeadsView leads={leadData} onImport={() => fileRef.current?.click()} />}
        {page === "sequences" && <SequencesView />}
        {page === "inbox" && <InboxView />}
        {page === "senders" && <SendersView />}
        {page === "analytics" && <AnalyticsView />}
        {page === "settings" && <SettingsView />}
      </div>
    </main>
    <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(event) => importCsv(event.target.files?.[0])} />
    {campaignModal && <NewCampaignModal onClose={() => setCampaignModal(false)} />}
    {toast && <div className="toast"><Check size={16} />{toast}</div>}
  </div>;
}
