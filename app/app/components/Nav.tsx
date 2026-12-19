"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Box,
  CheckCircle2,
  FileText,
  IndianRupee,
  Layers,
  LayoutDashboard,
  Lock,
  Menu,
  Search,
  TrendingUp,
  Unlock,
  Users,
  X,
} from "lucide-react";
import ThemeSwitcher from "./ThemeSwitcher";
import CommandPalette from "./CommandPalette";
import { useShowRates } from "@/lib/rates-pref";
import { useEditMode } from "./EditModeProvider";

type NavItem = {
  href: string;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
};

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: "Overview",
    items: [
      { href: "/dashboard", label: "Stock Dashboard", Icon: LayoutDashboard },
      { href: "/analytics", label: "Analytics", Icon: TrendingUp },
      { href: "/settled", label: "Settled / Paid", Icon: CheckCircle2 },
    ],
  },
  {
    title: "Operations",
    items: [
      { href: "/inbound", label: "Inbound Parcel", Icon: ArrowDownToLine },
      { href: "/outbound", label: "Outbound Sale", Icon: ArrowUpFromLine },
    ],
  },
  {
    title: "Directory & Audit",
    items: [
      { href: "/items", label: "Items", Icon: Layers },
      { href: "/parties", label: "Parties", Icon: Users },
      { href: "/logs", label: "Daily Logs", Icon: FileText },
    ],
  },
];

function openCommandPalette() {
  window.dispatchEvent(new Event("lt-open-command"));
}

function BrandLogo() {
  return (
    <Link href="/" className="flex items-center gap-2.5 group">
      <div className="w-8 h-8 rounded-lg bg-accent text-accent-ink flex items-center justify-center shadow-sm shrink-0">
        <Box className="w-4 h-4" />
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
      <button
        type="button"
        onClick={() => {
          onNavigate?.();
          openCommandPalette();
        }}
        className="w-full flex items-center justify-between gap-2 rounded-lg border bg-input px-2.5 py-2 text-xs text-muted hover:text-ink hover:border-line-strong transition-colors"
      >
        <span className="inline-flex items-center gap-2 truncate">
          <Search className="w-3.5 h-3.5 shrink-0" />
          <span>Quick jump…</span>
        </span>
        <kbd className="rounded border px-1.5 py-0.25 text-[10px] font-mono text-subtle shrink-0">
          Ctrl+K
        </kbd>
      </button>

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
            {group.items.map(({ href, label, Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={onNavigate}
                  className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-colors ${
                    active
                      ? "bg-accent-soft text-accent font-semibold"
                      : "text-nav-ink hover:bg-soft hover:text-ink font-medium"
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? "text-accent" : "text-subtle"}`} />
                  <span>{label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function SidebarFooterControls({ onCloseMobile }: { onCloseMobile?: () => void }) {
  const [showRates, setShowRates] = useShowRates();
  const { editMode, remainingMinutes, openUnlockModal, lockEditMode } = useEditMode();

  return (
    <div className="p-3 border-t space-y-2">
      <button
        type="button"
        onClick={() => {
          onCloseMobile?.();
          if (editMode) {
            lockEditMode();
          } else {
            openUnlockModal();
          }
        }}
        className={`w-full flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
          editMode
            ? "bg-warn-soft border-warn/40 text-warn"
            : "bg-input text-muted hover:text-ink hover:bg-soft"
        }`}
        title={editMode ? "Click to lock & exit Edit Mode" : "Unlock password-protected Edit Mode"}
      >
        <span className="inline-flex items-center gap-1.5">
          {editMode ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
          <span>Edit Mode</span>
        </span>
        <span className="text-[10px] uppercase tracking-wider tabular-nums">
          {editMode ? `${remainingMinutes}m · Lock` : "Locked"}
        </span>
      </button>
      <button
        type="button"
        onClick={() => setShowRates(!showRates)}
        className={`w-full flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
          showRates
            ? "bg-accent-soft border-accent/30 text-accent"
            : "bg-input text-muted hover:text-ink hover:bg-soft"
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <IndianRupee className="w-3.5 h-3.5" />
          <span>Rates &amp; Value</span>
        </span>
        <span className="text-[10px] uppercase tracking-wider">
          {showRates ? "Shown" : "Hidden"}
        </span>
      </button>
      <ThemeSwitcher fullWidth />
      <p className="px-1 text-[11px] text-subtle">Live sync · Auto-logged daily</p>
    </div>
  );
}

export default function Nav() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { editMode, openUnlockModal, lockEditMode } = useEditMode();

  return (
    <>
      <CommandPalette />

      <header className="lg:hidden sticky top-0 z-30 border-b bg-nav backdrop-blur-md">
        <div className="px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="p-2 -ml-1.5 rounded-lg text-nav-ink hover:bg-soft hover:text-ink"
            >
              <Menu className="w-5 h-5" />
            </button>
            <BrandLogo />
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => (editMode ? lockEditMode() : openUnlockModal())}
              aria-label={editMode ? "Exit Edit Mode" : "Unlock Edit Mode"}
              title={editMode ? "Exit Edit Mode" : "Unlock Edit Mode"}
              className={`rounded-lg border px-2 py-1.5 text-xs inline-flex items-center gap-1 transition-colors ${
                editMode
                  ? "border-warn/40 bg-warn-soft text-warn font-medium"
                  : "text-muted hover:text-ink hover:bg-soft"
              }`}
            >
              {editMode ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{editMode ? "Editing" : "Edit"}</span>
            </button>
            <button
              type="button"
              onClick={openCommandPalette}
              aria-label="Quick search"
              className="rounded-lg border px-2.5 py-1.5 text-xs text-muted hover:text-ink hover:bg-soft inline-flex items-center gap-1"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="font-mono text-[10px]">⌘K</span>
            </button>
            <ThemeSwitcher />
          </div>
        </div>
      </header>

      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex"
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
                <X className="w-4 h-4" />
              </button>
            </div>
            <SidebarLinks pathname={pathname} onNavigate={() => setMobileOpen(false)} />
            <SidebarFooterControls onCloseMobile={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      <aside className="hidden lg:flex lg:flex-col w-60 shrink-0 border-r bg-sidebar sticky top-0 h-screen">
        <div className="h-16 px-4 border-b flex items-center">
          <BrandLogo />
        </div>
        <SidebarLinks pathname={pathname} />
        <SidebarFooterControls />
      </aside>
    </>
  );
}
