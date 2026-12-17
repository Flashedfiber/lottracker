"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import ThemeSwitcher from "./ThemeSwitcher";

type SessionInfo = {
  uid: string;
  username: string;
  name: string;
  exp: number;
};

type NavItem = {
  href: string;
  label: string;
  icon: React.ReactNode;
};

const iconProps = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.85,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: "Overview",
    items: [
      {
        href: "/dashboard",
        label: "Stock Dashboard",
        icon: (
          <svg {...iconProps}>
            <rect x="3" y="3" width="7" height="9" rx="1.5" />
            <rect x="14" y="3" width="7" height="5" rx="1.5" />
            <rect x="14" y="12" width="7" height="9" rx="1.5" />
            <rect x="3" y="16" width="7" height="5" rx="1.5" />
          </svg>
        ),
      },
      {
        href: "/analytics",
        label: "Analytics",
        icon: (
          <svg {...iconProps}>
            <path d="M3 3v18h18" />
            <path d="M7 14l4-4 4 3 5-6" />
          </svg>
        ),
      },
      {
        href: "/settled",
        label: "Settled / Paid",
        icon: (
          <svg {...iconProps}>
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
            <path d="m9 11 3 3L22 4" />
          </svg>
        ),
      },
    ],
  },
  {
    title: "Operations",
    items: [
      {
        href: "/inbound",
        label: "Inbound Parcel",
        icon: (
          <svg {...iconProps}>
            <path d="M12 3v12" />
            <path d="m7 10 5 5 5-5" />
            <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
          </svg>
        ),
      },
      {
        href: "/outbound",
        label: "Outbound Sale",
        icon: (
          <svg {...iconProps}>
            <path d="M12 15V3" />
            <path d="m7 8 5-5 5 5" />
            <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
          </svg>
        ),
      },
    ],
  },
  {
    title: "Directory & Audit",
    items: [
      {
        href: "/items",
        label: "Items",
        icon: (
          <svg {...iconProps}>
            <path d="m12 3 8 4.5-8 4.5-8-4.5Z" />
            <path d="m4 12 8 4.5 8-4.5" />
            <path d="m4 16.5 8 4.5 8-4.5" />
          </svg>
        ),
      },
      {
        href: "/parties",
        label: "Parties",
        icon: (
          <svg {...iconProps}>
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
        ),
      },
      {
        href: "/logs",
        label: "Daily Logs",
        icon: (
          <svg {...iconProps}>
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
            <path d="M14 2v6h6" />
            <path d="M8 13h8" />
            <path d="M8 17h5" />
          </svg>
        ),
      },
      {
        href: "/users",
        label: "Team Users",
        icon: (
          <svg {...iconProps}>
            <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
        ),
      },
    ],
  },
];

function BrandLogo() {
  return (
    <Link href="/" className="flex items-center gap-2.5 group">
      <div className="w-8 h-8 rounded-lg bg-accent text-accent-ink flex items-center justify-center shadow-sm shrink-0">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
          <path d="m3.3 7 8.7 5 8.7-5" />
          <path d="M12 22V12" />
        </svg>
      </div>
      <div className="leading-tight">
        <p className="font-semibold text-sm tracking-tight text-ink group-hover:text-accent transition-colors">
          Lot Tracker
        </p>
        <p className="text-[11px] text-subtle">Inventory Console</p>
      </div>
    </Link>
  );
}

function SidebarLinks({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
      <div className="grid grid-cols-2 gap-1.5">
        <Link
          href="/inbound"
          onClick={onNavigate}
          className="inline-flex items-center justify-center gap-1 rounded-lg bg-accent text-accent-ink px-2.5 py-2 text-xs font-medium hover:opacity-90 transition-opacity"
        >
          <span>+ Inbound</span>
        </Link>
        <Link
          href="/outbound"
          onClick={onNavigate}
          className="inline-flex items-center justify-center gap-1 rounded-lg border bg-surface px-2.5 py-2 text-xs font-medium text-ink hover:bg-soft transition-colors"
        >
          <span>+ Sale</span>
        </Link>
      </div>

      {NAV_GROUPS.map((group) => (
        <div key={group.title}>
          <p className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-subtle">
            {group.title}
          </p>
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-colors ${
                    active
                      ? "bg-accent-soft text-accent font-semibold"
                      : "text-nav-ink hover:bg-soft hover:text-ink font-medium"
                  }`}
                >
                  <span className={active ? "text-accent" : "text-subtle"}>{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function formatRemaining(seconds: number): string {
  if (seconds <= 0) return "Expired";
  const mins = Math.ceil(seconds / 60);
  if (mins >= 60) return "60m left";
  return `${mins}m left`;
}

function UserFooterCard({
  user,
  remainingSec,
  onLogout,
  loggingOut,
}: {
  user: SessionInfo | null;
  remainingSec: number | null;
  onLogout: () => void;
  loggingOut: boolean;
}) {
  if (!user) return null;
  const initial = (user.name || user.username).charAt(0).toUpperCase();
  const lowTime = remainingSec !== null && remainingSec <= 300;

  return (
    <div className="rounded-xl border bg-surface p-2.5 space-y-2">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-full bg-accent-soft text-accent font-semibold text-xs flex items-center justify-center shrink-0">
          {initial}
        </div>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="text-xs font-semibold text-ink truncate">{user.name}</p>
          <p className="text-[11px] font-mono text-subtle truncate">@{user.username}</p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-line text-[11px]">
        <span className={lowTime ? "text-warn font-medium" : "text-subtle"}>
          {remainingSec !== null ? `Auto-logout · ${formatRemaining(remainingSec)}` : "1h session"}
        </span>
        <button
          type="button"
          onClick={onLogout}
          disabled={loggingOut}
          className="font-medium text-danger hover:underline disabled:opacity-50"
        >
          {loggingOut ? "..." : "Logout"}
        </button>
      </div>
    </div>
  );
}

export default function Nav() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState<SessionInfo | null>(null);
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const isLoginPage = pathname === "/login";

  const performLogout = useCallback(async (expired = false) => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {}
    const target = expired ? "/login?expired=1" : "/login?loggedOut=1";
    window.location.assign(target);
  }, []);

  // Load current session user on navigation.
  useEffect(() => {
    if (isLoginPage) return;
    let active = true;
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (!data.authenticated) {
          performLogout(Boolean(data.expired));
          return;
        }
        setUser(data.user);
        setRemainingSec(Math.max(0, data.user.exp - Math.floor(Date.now() / 1000)));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isLoginPage, pathname, performLogout]);

  // Enforce 1-hour auto-logout timer on the client (even while Dashboard polls).
  useEffect(() => {
    if (isLoginPage || !user) return;

    const checkExpiry = () => {
      const left = user.exp - Math.floor(Date.now() / 1000);
      setRemainingSec(Math.max(0, left));
      if (left <= 0) {
        performLogout(true);
      }
    };

    const interval = setInterval(checkExpiry, 15_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") checkExpiry();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [isLoginPage, user, performLogout]);

  if (isLoginPage) {
    return null;
  }

  return (
    <>
      {/* Mobile / tablet top header */}
      <header className="lg:hidden sticky top-0 z-30 border-b bg-nav backdrop-blur-md">
        <div className="px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="p-2 -ml-1.5 rounded-lg text-nav-ink hover:bg-soft hover:text-ink"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <BrandLogo />
          </div>
          <div className="flex items-center gap-2">
            {user && (
              <button
                type="button"
                onClick={() => performLogout(false)}
                className="rounded-lg border px-2.5 py-1.5 text-xs font-medium text-danger hover:bg-danger-soft"
              >
                Logout
              </button>
            )}
            <ThemeSwitcher />
          </div>
        </div>
      </header>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <aside className="w-64 max-w-[82vw] h-full bg-sidebar border-r flex flex-col shadow-2xl">
            <div className="h-14 px-4 border-b flex items-center justify-between">
              <BrandLogo />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-soft"
              >
                ✕
              </button>
            </div>
            <SidebarLinks pathname={pathname} onNavigate={() => setMobileOpen(false)} />
            <div className="p-3 border-t space-y-2.5">
              <UserFooterCard
                user={user}
                remainingSec={remainingSec}
                onLogout={() => performLogout(false)}
                loggingOut={loggingOut}
              />
              <ThemeSwitcher fullWidth />
            </div>
          </aside>
        </div>
      )}

      {/* Desktop persistent left sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-60 shrink-0 border-r bg-sidebar sticky top-0 h-screen">
        <div className="h-16 px-4 border-b flex items-center">
          <BrandLogo />
        </div>
        <SidebarLinks pathname={pathname} />
        <div className="p-3 border-t space-y-2.5">
          <UserFooterCard
            user={user}
            remainingSec={remainingSec}
            onLogout={() => performLogout(false)}
            loggingOut={loggingOut}
          />
          <ThemeSwitcher fullWidth />
        </div>
      </aside>
    </>
  );
}
