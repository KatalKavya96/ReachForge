"use client";

import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Bot,
  Check,
  CheckCircle2,
  ChevronRight,
  CirclePlay,
  Database,
  FileCheck2,
  Flame,
  Gauge,
  Globe2,
  Inbox,
  ListChecks,
  Mail,
  Menu,
  MessageSquareReply,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  UserRoundCheck,
  Users,
  WandSparkles,
  X,
  Zap,
} from "lucide-react";
import { useState } from "react";

const audienceOptions = [
  {
    id: "sales",
    label: "For sales teams",
    headline: "Give every rep a cleaner path to the right conversation.",
    copy: "Build focused account lists, verify contact details, and carry real company context into every first touch.",
    cards: [
      ["01", "Lists reps can trust", "Keep sources, verification status, and fit signals attached to every lead."],
      ["02", "Context before contact", "Turn research evidence into a useful reason to reach out—not an empty merge tag."],
      ["03", "Replies in one place", "Route every response into a shared inbox with the full campaign history."],
      ["04", "Health stays visible", "Watch sender capacity and deliverability before they become a pipeline problem."],
    ],
  },
  {
    id: "agencies",
    label: "For outbound agencies",
    headline: "Operate every client campaign from one controlled system.",
    copy: "Standardize research, approvals, sender safety, and reporting without flattening every client into the same playbook.",
    cards: [
      ["01", "Repeatable setup", "Turn proven audience and sequence structures into a reliable operating model."],
      ["02", "Visible approvals", "Keep human sign-off between AI-assisted drafting and live campaign enrollment."],
      ["03", "Clear boundaries", "Separate sender controls, lead data, and suppression rules by workspace."],
      ["04", "Outcome reporting", "Follow messages, replies, positive intent, and meetings from the same source."],
    ],
  },
  {
    id: "founders",
    label: "For founders",
    headline: "Run thoughtful founder-led sales without living in spreadsheets.",
    copy: "Stay close to the market while ReachForge handles the operational detail behind research, follow-up, and reply tracking.",
    cards: [
      ["01", "Start narrow", "Define one audience, one offer, and one strong reason for the conversation."],
      ["02", "Keep your voice", "Use AI for leverage while you retain control over what prospects actually receive."],
      ["03", "Know who replied", "See interested conversations without searching across inboxes and tabs."],
      ["04", "Learn quickly", "Compare campaign signals and refine the offer before adding more volume."],
    ],
  },
  {
    id: "revops",
    label: "For RevOps",
    headline: "Make outbound observable, governed, and easier to improve.",
    copy: "Bring lead provenance, campaign state, sender policy, queue health, and audit history into a single operating surface.",
    cards: [
      ["01", "Traceable data", "Retain sources and evidence instead of moving anonymous rows between tools."],
      ["02", "Server-side controls", "Keep live-send activation and safety checks outside the browser."],
      ["03", "Auditable changes", "Track operational events and protected administration in one system."],
      ["04", "Connected metrics", "Measure the full path from imported lead to reply and meeting."],
    ],
  },
];

const outcomeCards = [
  {
    icon: Target,
    title: "Better targeting",
    copy: "Fit scores, research signals, and source evidence help teams choose who deserves a message.",
    tag: "QUALIFY FIRST",
  },
  {
    icon: WandSparkles,
    title: "Useful personalization",
    copy: "AI-assisted sequences begin with actual company context and remain human-approved.",
    tag: "KEEP YOUR VOICE",
  },
  {
    icon: ShieldCheck,
    title: "Safer sending",
    copy: "Verification, suppression, timing, sender state, and reply state are checked before delivery.",
    tag: "PROTECT THE DOMAIN",
  },
];

export function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [audience, setAudience] = useState("sales");
  const activeAudience = audienceOptions.find((item) => item.id === audience) ?? audienceOptions[0];

  return (
    <div className="forge-page">
      <header className="forge-nav">
        <Link className="forge-brand" href="/" aria-label="ReachForge home">
          <span><Flame size={19} /></span>
          <strong>ReachForge</strong>
        </Link>
        <nav className={menuOpen ? "open" : ""} aria-label="Primary navigation">
          <a href="#platform" onClick={() => setMenuOpen(false)}>Platform</a>
          <a href="#data" onClick={() => setMenuOpen(false)}>Our workflow</a>
          <a href="#why" onClick={() => setMenuOpen(false)}>Why ReachForge</a>
          <a href="#use-cases" onClick={() => setMenuOpen(false)}>Use cases</a>
          <a href="#safety" onClick={() => setMenuOpen(false)}>Safety</a>
          <Link className="forge-mobile-login" href="/login?next=/app">Sign in</Link>
        </nav>
        <div className="forge-nav-actions">
          <Link href="/login?next=/app">Sign in</Link>
          <Link className="forge-button forge-button-small" href="/login?next=/app">Get started</Link>
        </div>
        <button
          className="forge-menu"
          type="button"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((value) => !value)}
        >
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
      </header>

      <main className="forge-main">
        <section className="forge-hero">
          <div className="forge-geometry forge-geometry-left" />
          <div className="forge-geometry forge-geometry-right" />
          <div className="forge-hero-copy">
            <div className="forge-rating">
              <span><Flame size={14} /></span>
              <strong>1FORGE OUTBOUND OS</strong>
              <i />
              <span className="forge-rating-stars">★★★★★</span>
              <em>human controlled</em>
            </div>
            <h1>Find leads that <span>reply.</span></h1>
            <p>Turn verified prospects, real company research, and approved outreach into conversations your team can act on.</p>
            <Link className="forge-button forge-hero-button" href="/login?next=/app">
              <Sparkles size={16} /> Enter your workspace
            </Link>
          </div>

          <div className="forge-product" id="platform">
            <div className="forge-product-topbar">
              <div className="forge-product-brand"><Flame size={13} /><strong>RF</strong></div>
              <div className="forge-product-search"><Search size={13} /><span>Search leads, companies, campaigns…</span></div>
              <div className="forge-product-icons"><span>?</span><span>↗</span><i /></div>
            </div>
            <div className="forge-product-body">
              <aside className="forge-product-rail">
                <span className="active"><Users size={15} /></span>
                <span><Target size={15} /></span>
                <span><ListChecks size={15} /></span>
                <span><Inbox size={15} /></span>
                <span><BarChart3 size={15} /></span>
                <span className="rail-bottom"><Gauge size={15} /></span>
              </aside>
              <aside className="forge-filter-panel">
                <div className="forge-filter-heading"><strong>Lead explorer</strong><button>Clear all</button></div>
                <label><Search size={11} /> Name or company</label>
                <div className="forge-filter-group active"><span><Target size={12} /> Market & service</span><ChevronRight size={12} /></div>
                <div className="forge-filter-input">B2B SaaS <X size={9} /></div>
                <div className="forge-filter-group"><span><Globe2 size={12} /> Region</span><ChevronRight size={12} /></div>
                <div className="forge-filter-input">India + Global <X size={9} /></div>
                <div className="forge-filter-group"><span><Users size={12} /> Team size</span><ChevronRight size={12} /></div>
                <div className="forge-filter-group"><span><Sparkles size={12} /> Buying signals</span><ChevronRight size={12} /></div>
                <div className="forge-filter-tags"><small>INCLUDE</small><span>Hiring</span><span>New market</span></div>
                <div className="forge-filter-group"><span><Database size={12} /> Data quality</span><ChevronRight size={12} /></div>
                <button className="forge-filter-action"><Search size={12} /> Find qualified leads</button>
              </aside>
              <div className="forge-results">
                <div className="forge-results-heading">
                  <div><strong>People</strong><span>1,158 qualified results</span></div>
                  <div><button className="accent"><Users size={11} /> Add to campaign</button><button>Export</button><button>Save view</button></div>
                </div>
                <div className="forge-table">
                  <div className="forge-table-row forge-table-head">
                    <span>Person</span><span>Company</span><span>Verified email</span><span>Fit</span><span>Signal</span>
                  </div>
                  {[
                    ["AK", "Ananya Bose", "Hearth & Hue", "ananya@hearth.co", "94", "Manual qualification"],
                    ["AM", "Aarav Mehta", "Northstar Stays", "aarav@northstar.io", "91", "Mobile booking friction"],
                    ["DK", "Diya Kapoor", "Veda Organics", "diya@veda.co", "89", "Catalogue expansion"],
                    ["RI", "Rohan Iyer", "KiteLedger", "rohan@kiteledger.io", "86", "Product team hiring"],
                    ["KS", "Kabir Singh", "UrbanNest", "kabir@urbannest.co", "84", "Multi-location ops"],
                    ["MI", "Mira Jain", "ParcelPilot", "mira@parcelpilot.io", "81", "New market launch"],
                  ].map(([initials, name, company, email, score, signal], index) => (
                    <div className="forge-table-row" key={email}>
                      <span><b className={`forge-avatar avatar-${index}`}>{initials}</b><i><strong>{name}</strong><small>Decision maker</small></i></span>
                      <span>{company}</span>
                      <span><CheckCircle2 size={11} /> {email}</span>
                      <span><em>{score}</em></span>
                      <span>{signal}</span>
                    </div>
                  ))}
                </div>
                <div className="forge-results-footer"><span>Verified and researched today</span><div><b>1</b><span>2</span><span>3</span><span>…</span><span>48</span></div></div>
              </div>
            </div>

            <div className="forge-lead-card">
              <div className="forge-lead-cover"><span>AB</span><i><Check size={11} /></i></div>
              <h3>Ananya Bose</h3>
              <p>Director · Hearth & Hue</p>
              <ul>
                <li><Target size={13} /><span><small>FIT SIGNAL</small>Manual WhatsApp qualification</span></li>
                <li><Mail size={13} /><span><small>VERIFIED EMAIL</small>ananya@hearth.co</span></li>
                <li><Sparkles size={13} /><span><small>BEST ANGLE</small>AI agent with human handoff</span></li>
              </ul>
              <button><Zap size={13} /> Add to campaign</button>
            </div>

            <button className="forge-play" aria-label="Preview ReachForge workspace">
              <CirclePlay size={23} />
            </button>
          </div>
        </section>

        <section className="forge-stack" aria-label="Compatible workflow tools">
          <span>Fits the stack you already use</span>
          <div>
            <strong>GOOGLE WORKSPACE</strong>
            <strong>APOLLO</strong>
            <strong>ZEROBOUNCE</strong>
            <strong>OPENAI</strong>
            <strong>CSV</strong>
          </div>
        </section>

        <section className="forge-metrics" id="data">
          <article><span className="metric-icon red"><Target size={23} /></span><div><strong>1</strong><p>source of truth</p></div></article>
          <article><span className="metric-icon green"><ShieldCheck size={23} /></span><div><strong>8</strong><p>activation checks</p></div></article>
          <article><span className="metric-icon navy"><UserRoundCheck size={23} /></span><div><strong>100%</strong><p>human approved</p></div></article>
        </section>

        <section className="forge-outcomes" id="why">
          <div className="forge-section-heading">
            <span>BUILT FOR BETTER OUTBOUND</span>
            <h2>Why teams choose <em>ReachForge</em></h2>
            <p>Less tool-switching. Better context. Clear control at every step.</p>
          </div>
          <div className="forge-outcome-grid">
            {outcomeCards.map(({ icon: Icon, title, copy, tag }) => (
              <article key={title}>
                <div><span><Icon size={18} /></span><small>{tag}</small></div>
                <h3>{title}</h3>
                <p>{copy}</p>
                <div className="forge-outcome-line"><i /><i /><i /><i /><i /></div>
              </article>
            ))}
          </div>
          <Link className="forge-button" href="/login?next=/app">See the workspace <ArrowRight size={15} /></Link>
        </section>

        <section className="forge-dark-section">
          <div className="forge-dark-heading">
            <span>CONNECTED BY DESIGN</span>
            <h2>Integrate every step into one workflow.</h2>
          </div>
          <div className="forge-bento">
            <article className="forge-bento-orbit">
              <div className="forge-orbits">
                <span className="orbit-center"><Flame size={25} /></span>
                <i className="orbit-ring ring-one" />
                <i className="orbit-ring ring-two" />
                <span className="orbit-node node-one"><Database size={18} /></span>
                <span className="orbit-node node-two"><Mail size={18} /></span>
                <span className="orbit-node node-three"><Bot size={18} /></span>
                <span className="orbit-node node-four"><FileCheck2 size={18} /></span>
              </div>
              <h3>Bring the stack together</h3>
              <p>Lead sources, verification, AI, Gmail, queues, and reporting—without losing the context between them.</p>
            </article>
            <article className="forge-bento-workflow">
              <div className="bento-copy"><span>FROM SIGNAL TO SEQUENCE</span><h3>Research and act from the same record.</h3><p>Turn a real company signal into a tailored message, then keep the evidence beside the campaign.</p></div>
              <div className="bento-mini-ui">
                <div className="mini-ui-head"><Sparkles size={13} /> Personalization draft <span>Approved</span></div>
                <div className="mini-ui-context"><strong>Research signal</strong><p>Hearth & Hue handles product enquiries through a manual WhatsApp workflow.</p></div>
                <div className="mini-ui-message"><small>FIRST TOUCH</small><strong>A practical idea for Hearth & Hue</strong><p>Hi Ananya, I noticed your team is managing product enquiries through WhatsApp…</p></div>
              </div>
            </article>
            <article className="forge-bento-safety">
              <div><ShieldCheck size={26} /><span><strong>Safe to send</strong><small>8 checks passed</small></span></div>
              <ul><li><Check /> Verified recipient</li><li><Check /> Suppression clear</li><li><Check /> Sender healthy</li></ul>
            </article>
            <article className="forge-bento-inbox">
              <div className="inbox-badge"><MessageSquareReply size={20} /></div>
              <div><span>POSITIVE REPLY</span><h3>“Yes, this is relevant.”</h3><p>Future steps stopped automatically.</p></div>
            </article>
          </div>
        </section>

        <section className="forge-proof-banner" id="safety">
          <div>
            <span><ShieldCheck size={16} /> SEND-SAFETY FIRST</span>
            <h2>Verified before every send.</h2>
            <div><Link className="forge-button" href="/login?next=/app"><Sparkles size={15} /> Enter workspace</Link><a href="#use-cases">See the workflow</a></div>
          </div>
          <div className="forge-proof-checks">
            <span><CheckCircle2 size={19} /> Fresh verification</span>
            <span><CheckCircle2 size={19} /> Reply-aware sequences</span>
            <span><CheckCircle2 size={19} /> Permanent suppression</span>
            <span><CheckCircle2 size={19} /> Server-side live-send lock</span>
          </div>
        </section>

        <section className="forge-use-cases" id="use-cases">
          <div className="forge-section-heading">
            <span>USE CASES</span>
            <h2>See how <em>ReachForge</em> fits your team.</h2>
          </div>
          <div className="forge-audience-tabs" role="tablist" aria-label="Audience">
            {audienceOptions.map((item) => (
              <button
                className={audience === item.id ? "active" : ""}
                key={item.id}
                onClick={() => setAudience(item.id)}
                role="tab"
                type="button"
                aria-selected={audience === item.id}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="forge-audience-panel">
            <div className="forge-audience-art">
              <div className="forge-audience-window">
                <div><span /><span /><span /></div>
                <article><small>CAMPAIGN SIGNAL</small><strong>Website conversion gap</strong><p>High-fit account · verified decision maker</p></article>
                <article><small>SEQUENCE STATUS</small><strong>4 steps approved</strong><div><i /><i /><i /><i /></div></article>
                <article><small>OUTCOME</small><strong>Positive reply</strong><p>Conversation moved to unified inbox</p></article>
              </div>
              <blockquote>“Build a system around good conversations—not more noise.”<span>THE 1FORGE PRINCIPLE</span></blockquote>
            </div>
            <div className="forge-audience-content">
              <h3>{activeAudience.headline}</h3>
              <p>{activeAudience.copy}</p>
              <div className="forge-audience-card-grid">
                {activeAudience.cards.map(([number, title, copy]) => (
                  <article key={number}><small>{number}</small><strong>{title}</strong><p>{copy}</p></article>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="forge-demo-results">
          <div className="forge-section-heading">
            <span>INSIDE THE DEMO WORKSPACE</span>
            <h2>A full outbound loop, already connected.</h2>
          </div>
          <div className="forge-demo-grid">
            <article>
              <div><strong>316</strong><span>messages sent</span></div>
              <h3>India · Website refresh</h3>
              <p>Focused outreach to D2C and hospitality teams around a clear homepage teardown offer.</p>
              <ul><li><Check /> 438 leads imported</li><li><Check /> 34 replies captured</li><li><Check /> 13 positive replies</li></ul>
            </article>
            <article>
              <div><strong>9</strong><span>positive replies</span></div>
              <h3>Operations automation</h3>
              <p>A signal-led campaign for service businesses with a workflow opportunity map as the offer.</p>
              <ul><li><Check /> 320 leads imported</li><li><Check /> 154 messages sent</li><li><Check /> 4 meetings tracked</li></ul>
            </article>
          </div>
          <div className="forge-quote">
            <div><span><Flame size={21} /></span><strong>1FORGE NOTE</strong></div>
            <blockquote>“Outbound gets better when the research, message, safety rules, and reply live in the same system.”</blockquote>
            <Link href="/login?next=/app">Explore the demo <ArrowRight size={16} /></Link>
          </div>
        </section>

        <section className="forge-final-cta">
          <div className="forge-final-shape shape-one" />
          <div className="forge-final-shape shape-two" />
          <span>READY WHEN YOU ARE</span>
          <h2>Forge better conversations from the first lead.</h2>
          <p>Sign in to your private ReachForge workspace and continue the full outbound workflow.</p>
          <Link className="forge-button forge-button-light" href="/login?next=/app">
            <Zap size={16} /> Open ReachForge
          </Link>
        </section>
      </main>

      <footer className="forge-footer">
        <div className="forge-footer-top">
          <div>
            <Link className="forge-brand" href="/"><span><Flame size={18} /></span><strong>ReachForge</strong></Link>
            <p>The controlled outbound operating system from 1Forge.</p>
          </div>
          <div className="forge-footer-links">
            <div><strong>Platform</strong><a href="#platform">Lead explorer</a><a href="#data">Research & verification</a><a href="#safety">Sender safety</a><a href="#use-cases">Use cases</a></div>
            <div><strong>Workspace</strong><Link href="/login?next=/app">Sign in</Link><Link href="/login?next=/app">Campaigns</Link><Link href="/login?next=/app">Unified inbox</Link><Link href="/login?next=/app">Analytics</Link></div>
            <div><strong>Operations</strong><a href="#why">Why ReachForge</a><a href="#safety">Deliverability</a><Link href="/login?next=/app">Admin access</Link><a href="#platform">Product tour</a></div>
          </div>
        </div>
        <div className="forge-footer-bottom"><span>© {new Date().getFullYear()} 1Forge · ReachForge</span><span>Research carefully. Send responsibly. Learn continuously.</span></div>
      </footer>
    </div>
  );
}
