"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  Activity,
  Bell,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings2,
  Ticket,
  Users,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

type OrgOption = { _id: string; name: string; slug: string; logoUrl?: string };
type PortalSession = {
  user?: { id: string; name?: string; email?: string; role?: string };
  activeOrganizationId?: string | null;
  memberships?: Array<{ organizationId: OrgOption | null; role?: string }>;
};
type NavItem = { label: string; href: string; icon: typeof LayoutDashboard };

const organizerNav: NavItem[] = [
  { label: "Overview", href: "/organizer/dashboard", icon: LayoutDashboard },
  { label: "Events", href: "/organizer/events", icon: CalendarDays },
  { label: "Team", href: "/organizer/team", icon: Users },
  { label: "Analytics", href: "/organizer/analytics", icon: Activity },
  { label: "Settings", href: "/organizer/settings", icon: Settings2 },
];
const adminNav: NavItem[] = [
  { label: "Overview", href: "/admin/dashboard", icon: LayoutDashboard },
  { label: "Organizations", href: "/admin/organizations", icon: Building2 },
  { label: "Events", href: "/admin/events", icon: CalendarDays },
  { label: "Users", href: "/admin/users", icon: Users },
  { label: "Settings", href: "/admin/settings", icon: Settings2 },
];

export function PortalShell({
  portal,
  title,
  eyebrow,
  children,
}: {
  portal: "organizer" | "admin";
  title: string;
  eyebrow?: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [session, setSession] = useState<PortalSession | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [notice, setNotice] = useState("");
  const [today, setToday] = useState("");
  const nav = portal === "admin" ? adminNav : organizerNav;

  useEffect(() => {
    const noticeTimer = window.setTimeout(() => {
      setToday(
        new Intl.DateTimeFormat("en", {
          weekday: "short",
          month: "short",
          day: "numeric",
        }).format(new Date()),
      );
      const savedNotice = window.localStorage.getItem("eventora-notice");
      if (savedNotice) {
        setNotice(savedNotice);
        window.localStorage.removeItem("eventora-notice");
      }
    }, 0);
    apiFetch<PortalSession>("/auth/portal/session")
      .then(setSession)
      .catch(() => undefined);
    return () => window.clearTimeout(noticeTimer);
  }, []);

  const organizations = (session?.memberships || [])
    .map((item) => item.organizationId)
    .filter((org): org is OrgOption => Boolean(org));
  const activeMembership = session?.memberships?.find(
    (item) => item.organizationId?._id === session.activeOrganizationId,
  );

  async function switchOrganization(id: string) {
    if (!id || id === session?.activeOrganizationId) return;
    setSwitching(true);
    setNotice("");
    try {
      await apiFetch("/auth/portal/switch-organization", {
        method: "POST",
        body: JSON.stringify({ organizationId: id }),
      });
      window.location.reload();
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Could not switch workspace",
      );
      setSwitching(false);
    }
  }

  return (
    <div
      className={`phase3-shell ${portal === "admin" ? "phase3-admin" : "phase3-organizer"}`}
    >
      {menuOpen && (
        <button
          className="phase3-scrim"
          aria-label="Close navigation"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside
        className={`phase3-sidebar ${menuOpen ? "phase3-sidebar-open" : ""}`}
      >
        <Link
          href={
            portal === "admin" ? "/admin/dashboard" : "/organizer/dashboard"
          }
          className="phase3-brand"
        >
          <span className="phase3-brand-mark">
            <Ticket size={17} strokeWidth={2.3} />
          </span>
          <span>
            eventora<span className="phase3-brand-dot">.</span>
          </span>
        </Link>
        {portal === "organizer" ? (
          <label className="phase3-org-switch">
            <span className="phase3-org-avatar">
              {organizations
                .find((o) => o._id === session?.activeOrganizationId)
                ?.name?.slice(0, 1) || "E"}
            </span>
            <span className="phase3-org-copy">
              <small>WORKSPACE</small>
              <select
                aria-label="Active organization"
                value={session?.activeOrganizationId || ""}
                disabled={switching || !organizations.length}
                onChange={(event) =>
                  void switchOrganization(event.target.value)
                }
              >
                {organizations.length ? (
                  organizations.map((org) => (
                    <option value={org._id} key={org._id}>
                      {org.name}
                    </option>
                  ))
                ) : (
                  <option>Loading workspaces…</option>
                )}
              </select>
            </span>
            <ChevronDown size={14} />
          </label>
        ) : (
          <div className="phase3-admin-label">
            <span className="phase3-admin-pip" /> PLATFORM CONTROL
          </div>
        )}
        <p className="phase3-nav-label">WORKSPACE</p>
        <nav className="phase3-nav" aria-label="Primary navigation">
          {nav.map(({ label, href, icon: Icon }) => {
            const active =
              pathname === href ||
              (href !== "/organizer/dashboard" &&
                href !== "/admin/dashboard" &&
                pathname.startsWith(`${href}/`));
            return (
              <Link
                key={href}
                href={href}
                className={active ? "active" : ""}
                onClick={() => setMenuOpen(false)}
              >
                <Icon size={17} />
                <span>{label}</span>
                {active && <i />}
              </Link>
            );
          })}
        </nav>
        <div className="phase3-sidebar-bottom">
          {portal === "organizer" && (
            <Link
              href="/organizer/events/create"
              className="phase3-create-link"
            >
              <span>+</span> Create an event <ChevronRight size={14} />
            </Link>
          )}
          <Link href="/" className="phase3-sidebar-help">
            <CircleHelp size={16} /> Help centre <ChevronRight size={14} />
          </Link>
          <div className="phase3-profile">
            <span className="phase3-profile-avatar">
              {session?.user?.name?.slice(0, 1) ||
                (portal === "admin" ? "A" : "O")}
            </span>
            <span>
              <b>{session?.user?.name || session?.user?.email || "Account"}</b>
              <small>
                {portal === "admin"
                  ? "Super admin"
                  : (activeMembership?.role || session?.user?.role || "Member")
                      .replaceAll("_", " ")
                      .toLowerCase()}
              </small>
            </span>
            <button
              type="button"
              title="Sign out"
              onClick={async () => {
                await apiFetch("/auth/portal/logout", { method: "POST" }).catch(
                  () => undefined,
                );
                window.location.assign(
                  portal === "admin" ? "/admin/login" : "/organizer/login",
                );
              }}
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>
      <main className="phase3-main">
        <header className="phase3-topbar">
          <div className="phase3-topbar-left">
            <button
              className="phase3-mobile-menu"
              aria-label="Open navigation"
              onClick={() => setMenuOpen(true)}
            >
              <Menu size={20} />
            </button>
            <span className="phase3-breadcrumb">
              {portal === "admin" ? "Platform" : "Workspace"}
              <ChevronRight size={14} />
              <b>{title}</b>
            </span>
          </div>
          <div className="phase3-top-actions">
            <span className="phase3-top-date">{today}</span>
            <button
              className="phase3-bell"
              aria-label="Notifications"
              onClick={() => setNotice("You’re all caught up.")}
            >
              <Bell size={17} />
            </button>
            <span className="phase3-top-avatar">
              {session?.user?.name?.slice(0, 1) ||
                (portal === "admin" ? "A" : "O")}
            </span>
          </div>
        </header>
        <div className="phase3-content">
          <div className="phase3-page-intro">
            <div>
              {eyebrow && <p>{eyebrow}</p>}
              <h1>{title}</h1>
            </div>
          </div>
          {notice && (
            <div className="phase3-notice" role="status">
              {notice}
              <button
                onClick={() => setNotice("")}
                aria-label="Dismiss notification"
              >
                <X size={14} />
              </button>
            </div>
          )}
          {children}
        </div>
      </main>
    </div>
  );
}

export function PageTitle({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="phase3-section-head">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatusPill({ status }: { status?: string | null }) {
  const normalizedStatus =
    typeof status === "string" && status.trim()
      ? status.trim().toLowerCase()
      : "unknown";

  const displayStatus = normalizedStatus.replaceAll("_", " ");

  return (
    <span className={`phase3-status phase3-status-${normalizedStatus}`}>
      <i />
      {displayStatus}
    </span>
  );
}

export function LoadingPanel({
  label = "Loading your workspace",
}: {
  label?: string;
}) {
  return (
    <div className="phase3-loading">
      <span className="phase3-spinner" />
      {label}
    </div>
  );
}

export function ErrorPanel({
  message,
  retry,
}: {
  message: string;
  retry?: () => void;
}) {
  return (
    <div className="phase3-error">
      <b>We couldn’t load this view.</b>
      <span>{message}</span>
      {retry && (
        <button
          className="phase3-button phase3-button-secondary"
          onClick={retry}
        >
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyPanel({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="phase3-empty">
      <span className="phase3-empty-icon">
        <CalendarDays size={22} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
