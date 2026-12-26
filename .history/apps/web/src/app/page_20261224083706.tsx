"use client";

import { useEffect } from "react";
import { apiFetch } from "@/lib/api";
import { useRouter } from "next/navigation";

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    apiFetch<{ redirectTo: string }>("/auth/portal/session")
      .then((session) => {
        router.replace(session.redirectTo);
      })
      .catch(() => {
        router.replace("/organizer/login");
      });
  }, [router]);
  return <main className="public-loading">Opening your workspace…</main>;
}

/* legacy implementation

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Clock3,
  CreditCard,
  Download,
  Ellipsis,
  ExternalLink,
  FileText,
  LayoutDashboard,
  LifeBuoy,
  MapPin,
  Menu,
  Plus,
  Search,
  Settings2,
  Ticket,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";

const navigation = [
  {
    section: "WORKSPACE",
    items: [
      { label: "Overview", icon: LayoutDashboard },
      { label: "Events", icon: CalendarDays },
      { label: "Attendees", icon: Users },
      { label: "Tickets", icon: Ticket },
      { label: "Tasks & reminders", icon: ClipboardList },
    ],
  },
  {
    section: "MANAGE",
    items: [
      { label: "Programs", icon: Activity },
      { label: "Expenses", icon: Wallet },
      { label: "Reports", icon: FileText },
    ],
  },
];

const stats: Array<{
  label: string;
  value: string;
  change: string;
  note: string;
  icon: LucideIcon;
  tone: string;
  trend: string;
}> = [];
const events: Array<{
  title: string;
  color: string;
  mark: string;
  type: string;
  date: string;
  place: string;
  attendees: number;
  capacity: number;
}> = [];
const activityItems: Array<{
  name: string;
  color: string;
  avatar: string;
  action: string;
  target: string;
  time: string;
}> = [];

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    apiFetch<{ redirectTo: string }>("/auth/portal/session")
      .then((session) => {
        router.replace(session.redirectTo);
      })
      .catch(() => {
        router.replace("/organizer/login");
      });
  }, [router]);
  return <main className="public-loading">Opening your workspace…</main>;
}

export function LegacyDashboard() {
  const [activeNav, setActiveNav] = useState("Overview");
  const [period, setPeriod] = useState("7 days");
  const [showCreate, setShowCreate] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);

  return (
    <main className="app-shell">
      <aside className={`sidebar ${mobileMenu ? "sidebar-open" : ""}`}>
        <div className="brand-row">
          <div className="brand-mark">
            <Ticket size={19} strokeWidth={2.5} />
          </div>
          <span className="brand-name">
            eventora<span className="brand-dot">.</span>
          </span>
          <button
            className="icon-button sidebar-close"
            onClick={() => setMobileMenu(false)}
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>
        <button className="workspace-switch">
          <span className="workspace-avatar">O</span>
          <span className="workspace-copy">
            <b>Organization</b>
            <small>Active workspace</small>
          </span>
          <ChevronDown size={15} />
        </button>
        <div className="side-nav">
          {navigation.map((group) => (
            <div className="nav-group" key={group.section}>
              <p className="nav-label">{group.section}</p>
              {group.items.map(({ label, icon: Icon }) => (
                <button
                  key={label}
                  onClick={() => setActiveNav(label)}
                  className={`nav-item ${activeNav === label ? "nav-active" : ""}`}
                >
                  <Icon size={17} strokeWidth={1.8} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
        <div className="sidebar-bottom">
          <div className="upgrade-card">
            <div className="upgrade-icon">
              <Ticket size={17} />
            </div>
            <b>Make every event count</b>
            <p>Unlock deeper insights and unlimited event tools.</p>
            <button onClick={() => setActiveNav("Plans")}>
              Explore plans <ArrowRight size={14} />
            </button>
          </div>
          <button className="nav-item">
            <Settings2 size={17} />
            <span>Settings</span>
          </button>
          <button className="nav-item">
            <LifeBuoy size={17} />
            <span>Help & support</span>
            <ExternalLink size={13} className="support-external" />
          </button>
          <div className="profile-row">
            <div className="profile-avatar">U</div>
            <div className="profile-copy">
              <b>Workspace user</b>
              <small>Authorized account</small>
            </div>
            <Ellipsis size={19} />
          </div>
        </div>
      </aside>

      <section className="main-column">
        <header className="topbar">
          <button
            className="icon-button mobile-menu-button"
            onClick={() => setMobileMenu(true)}
            aria-label="Open menu"
          >
            <Menu size={20} />
          </button>
          <div className="breadcrumbs">
            <span>Workspace</span>
            <ChevronRight size={14} />
            <b>{activeNav}</b>
          </div>
          <div className="topbar-actions">
            <label className="search-box">
              <Search size={16} />
              <input placeholder="Search anything..." aria-label="Search" />
              <kbd>⌘ K</kbd>
            </label>
            <button
              className="icon-button notification-button"
              aria-label="Notifications"
            >
              <Bell size={18} />
              <i />
            </button>
            <div className="top-avatar">SC</div>
          </div>
        </header>

        <div className="page-content">
          <div className="welcome-row">
            <div>
              <div className="eyebrow">
                <span className="live-dot" /> Live workspace date
              </div>
              <h1>
                Good morning, Sarah <span className="wave">✳</span>
              </h1>
              <p className="welcome-subtitle">
                Here&apos;s what&apos;s happening with your events today.
              </p>
            </div>
            <div className="welcome-actions">
              <button className="button button-secondary">
                <Download size={16} /> Export report
              </button>
              <button
                className="button button-primary"
                onClick={() => setShowCreate(true)}
              >
                <Plus size={17} /> Create event
              </button>
            </div>
          </div>

          {activeNav !== "Overview" && (
            <div className="section-notice">
              <div>
                <b>{activeNav}</b>
                <span>
                  {" "}
                  You&apos;re viewing the workspace overview while this module
                  is being set up.
                </span>
              </div>
              <button onClick={() => setActiveNav("Overview")}>
                Back to overview <ArrowRight size={14} />
              </button>
            </div>
          )}

          <section className="stats-grid" aria-label="Event statistics">
            {stats.map(
              ({ label, value, change, note, icon: Icon, tone, trend }) => (
                <article className="stat-card" key={label}>
                  <div className="stat-top">
                    <span>{label}</span>
                    <span className={`stat-icon ${tone}`}>
                      <Icon size={17} strokeWidth={2} />
                    </span>
                  </div>
                  <div className="stat-value">{value}</div>
                  <div className="stat-foot">
                    <span className={`stat-change ${trend}`}>
                      {trend === "up" ? (
                        <ArrowUpRight size={14} />
                      ) : (
                        <ArrowDownRight size={14} />
                      )}
                      {change}
                    </span>
                    <span>{note}</span>
                    <button
                      className="icon-button stat-more"
                      aria-label={`More ${label} options`}
                    >
                      <Ellipsis size={17} />
                    </button>
                  </div>
                </article>
              ),
            )}
          </section>

          <section className="analytics-grid">
            <article className="panel revenue-panel">
              <div className="panel-heading">
                <div>
                  <h2>Registration overview</h2>
                  <p>Track how your events are performing</p>
                </div>
                <div className="select-wrap">
                  <select
                    value={period}
                    onChange={(event) => setPeriod(event.target.value)}
                    aria-label="Registration period"
                  >
                    <option>7 days</option>
                    <option>30 days</option>
                    <option>90 days</option>
                  </select>
                  <ChevronDown size={14} />
                </div>
              </div>
              <div className="chart-legend">
                <span>
                  <i className="legend-dot violet-dot" /> Registrations
                </span>
                <span>
                  <i className="legend-dot gray-dot" /> Check-ins
                </span>
                <strong>
                  0 <small>total registrations</small>
                </strong>
              </div>
              <div className="chart-wrap">
                <div className="y-labels">
                  <span>800</span>
                  <span>600</span>
                  <span>400</span>
                  <span>200</span>
                  <span>0</span>
                </div>
                <div className="chart-area">
                  <div className="chart-gridlines">
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                  </div>
                  <svg
                    className="line-chart"
                    viewBox="0 0 760 204"
                    preserveAspectRatio="none"
                    role="img"
                    aria-label={`Registration and check-in activity over ${period}`}
                  >
                    <defs>
                      <linearGradient id="areaFill" x1="0" x2="0" y1="0" y2="1">
                        <stop
                          offset="0%"
                          stopColor="#8667f5"
                          stopOpacity=".17"
                        />
                        <stop
                          offset="100%"
                          stopColor="#8667f5"
                          stopOpacity="0"
                        />
                      </linearGradient>
                    </defs>
                    <path
                      d="M0 164 C42 157 45 132 95 141 S143 148 190 113 S237 122 285 103 S331 121 380 78 S426 102 475 82 S523 90 570 49 S617 70 665 34 S712 53 760 16 V204 H0Z"
                      fill="url(#areaFill)"
                    />
                    <path
                      d="M0 164 C42 157 45 132 95 141 S143 148 190 113 S237 122 285 103 S331 121 380 78 S426 102 475 82 S523 90 570 49 S617 70 665 34 S712 53 760 16"
                      fill="none"
                      stroke="#8062ed"
                      strokeWidth="3"
                      vectorEffect="non-scaling-stroke"
                    />
                    <path
                      d="M0 186 C42 181 49 170 95 176 S144 171 190 155 S238 165 285 146 S333 155 380 133 S430 143 475 129 S525 137 570 113 S620 127 665 104 S716 117 760 91"
                      fill="none"
                      stroke="#c6c0d8"
                      strokeWidth="2"
                      strokeDasharray="5 5"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                  <div className="x-labels">
                    <span>—</span>
                    <span>—</span>
                    <span>—</span>
                    <span>—</span>
                    <span>—</span>
                    <span>—</span>
                    <span>—</span>
                  </div>
                </div>
              </div>
            </article>

            <article className="panel attendance-panel">
              <div className="panel-heading">
                <div>
                  <h2>Attendance</h2>
                  <p>Across all active events</p>
                </div>
                <button className="icon-button" aria-label="Attendance options">
                  <Ellipsis size={19} />
                </button>
              </div>
              <div className="donut-area">
                <div className="donut-chart">
                  <div className="donut-center">
                    <strong>
                      0<span>%</span>
                    </strong>
                    <small>checked in</small>
                  </div>
                </div>
                <div className="donut-summary">
                  <b>
                    0 <span>of 0</span>
                  </b>
                  <small>tickets scanned</small>
                </div>
              </div>
              <div className="attendance-legend">
                <div>
                  <span>
                    <i className="legend-dot violet-dot" />
                    Checked in
                  </span>
                  <b>0</b>
                </div>
                <div>
                  <span>
                    <i className="legend-dot pale-dot" />
                    Not arrived
                  </span>
                  <b>0</b>
                </div>
              </div>
              <button
                className="text-link"
                onClick={() => setActiveNav("Attendees")}
              >
                View attendance report <ArrowRight size={15} />
              </button>
            </article>
          </section>

          <section className="lower-grid">
            <article className="panel events-panel">
              <div className="panel-heading">
                <div>
                  <h2>Upcoming events</h2>
                  <p>Your next moments are right around the corner</p>
                </div>
                <button
                  className="text-link"
                  onClick={() => setActiveNav("Events")}
                >
                  View all <ArrowRight size={15} />
                </button>
              </div>
              <div className="event-list">
                {events.map((event) => (
                  <div className="event-row" key={event.title}>
                    <div className={`event-art ${event.color}`}>
                      <span>{event.mark}</span>
                    </div>
                    <div className="event-info">
                      <div className="event-title-line">
                        <h3>{event.title}</h3>
                        <span className="event-type">{event.type}</span>
                      </div>
                      <div className="event-meta">
                        <span>
                          <CalendarDays size={13} />
                          {event.date}
                        </span>
                        <span>
                          <MapPin size={13} />
                          {event.place}
                        </span>
                      </div>
                    </div>
                    <div className="event-capacity">
                      <div>
                        <b>{event.attendees}</b>
                        <span> / {event.capacity}</span>
                      </div>
                      <div className="capacity-track">
                        <i
                          style={{
                            width: `${(event.attendees / event.capacity) * 100}%`,
                          }}
                        />
                      </div>
                    </div>
                    <button
                      className="icon-button event-arrow"
                      aria-label={`View ${event.title}`}
                    >
                      <ChevronRight size={17} />
                    </button>
                  </div>
                ))}
              </div>
              <button
                className="mobile-view-all"
                onClick={() => setActiveNav("Events")}
              >
                View all events <ArrowRight size={15} />
              </button>
            </article>

            <article className="panel activity-panel">
              <div className="panel-heading">
                <div>
                  <h2>Recent activity</h2>
                  <p>What&apos;s happening in your workspace</p>
                </div>
                <button className="icon-button" aria-label="Activity options">
                  <Ellipsis size={19} />
                </button>
              </div>
              <div className="activity-list">
                {activityItems.map((item) => (
                  <div className="activity-row" key={item.name}>
                    <div className={`activity-avatar ${item.color}`}>
                      {item.avatar}
                    </div>
                    <div className="activity-copy">
                      <p>
                        <b>{item.name}</b> {item.action}{" "}
                        <strong>{item.target}</strong>
                      </p>
                      <span>
                        <Clock3 size={12} />
                        {item.time}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              <button
                className="text-link activity-link"
                onClick={() => setActiveNav("Reports")}
              >
                View all activity <ArrowRight size={15} />
              </button>
            </article>
          </section>

          <footer className="page-footer">
            <span>© 2025 Eventora</span>
            <span>
              <CircleHelp size={13} /> Need a hand?{" "}
              <button>Visit our help center</button>
            </span>
            <span className="system-status">
              <i /> All systems operational
            </span>
          </footer>
        </div>
      </section>
      {showCreate && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => setShowCreate(false)}
        >
          <div
            className="create-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-heading">
              <div className="modal-icon">
                <CalendarDays size={19} />
              </div>
              <button
                className="icon-button"
                onClick={() => setShowCreate(false)}
                aria-label="Close dialog"
              >
                <X size={18} />
              </button>
            </div>
            <h2 id="create-title">Create a new event</h2>
            <p>
              Start with the basics. You can add tickets, speakers, and a
              program next.
            </p>
            <label>
              Event name
              <input autoFocus placeholder="e.g. Design Week 2025" />
            </label>
            <div className="modal-fields">
              <label>
                Event date
                <input type="date" />
              </label>
              <label>
                Event type
                <select defaultValue="">
                  <option value="" disabled>
                    Select type
                  </option>
                  <option>Conference</option>
                  <option>Workshop</option>
                  <option>Meetup</option>
                </select>
              </label>
            </div>
            <div className="modal-actions">
              <button
                className="button button-secondary"
                onClick={() => setShowCreate(false)}
              >
                Cancel
              </button>
              <button
                className="button button-primary"
                onClick={() => setShowCreate(false)}
              >
                Continue <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

*/
