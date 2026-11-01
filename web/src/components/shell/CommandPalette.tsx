"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import {
  LayoutDashboard,
  Search,
  Eye,
  FileText,
  ShieldCheck,
  ClipboardList,
  Wallet,
  BarChart3,
  BookOpen,
  Brain,
  ShieldAlert,
  Activity,
  Bell,
  Settings,
  MessageSquare,
  Moon,
  Sun,
  Power,
  Newspaper,
} from "lucide-react";
import { useTheme } from "@/providers/ThemeProvider";

const PAGES = [
  { name: "Overview", href: "/", icon: LayoutDashboard, keywords: "home dashboard" },
  { name: "Discover", href: "/discover", icon: Search, keywords: "scan find stocks" },
  { name: "Watchlist", href: "/watchlist", icon: Eye, keywords: "watch monitor" },
  { name: "Proposals", href: "/proposals", icon: FileText, keywords: "trade plan" },
  { name: "Approvals", href: "/approvals", icon: ShieldCheck, keywords: "approve reject" },
  { name: "Orders", href: "/orders", icon: ClipboardList, keywords: "order buy sell" },
  { name: "Positions", href: "/positions", icon: Wallet, keywords: "portfolio holdings" },
  { name: "Performance", href: "/performance", icon: BarChart3, keywords: "pnl returns stats" },
  { name: "Journal", href: "/journal", icon: BookOpen, keywords: "notes log" },
  { name: "Reflections", href: "/reflections", icon: Brain, keywords: "learning memory lessons trades" },
  { name: "Risk", href: "/risk", icon: ShieldAlert, keywords: "risk heat breakers" },
  { name: "Health", href: "/health", icon: Activity, keywords: "status system" },
  { name: "Alerts", href: "/alerts", icon: Bell, keywords: "notifications" },
  { name: "Briefings", href: "/briefings", icon: Newspaper, keywords: "morning news" },
  { name: "Settings", href: "/settings", icon: Settings, keywords: "config preferences" },
  { name: "Agent Chat", href: "/chat", icon: MessageSquare, keywords: "ai assistant" },
];

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const navigate = useCallback(
    (href: string) => {
      setOpen(false);
      router.push(href);
    },
    [router]
  );

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100]">
      {/* Overlay */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={() => setOpen(false)}
      />

      {/* Command dialog */}
      <div className="absolute left-1/2 top-[20%] w-full max-w-lg -translate-x-1/2">
        <Command
          className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-lg)]"
          label="Command palette"
        >
          <div className="flex items-center border-b border-border px-4">
            <Search className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
            <Command.Input
              placeholder="Search pages, actions…"
              className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              autoFocus
            />
            <kbd className="hidden sm:inline-flex h-5 items-center gap-0.5 rounded border border-border bg-muted px-1.5 text-[10px] font-medium text-muted-foreground">
              ESC
            </kbd>
          </div>

          <Command.List className="max-h-[320px] overflow-y-auto p-2">
            <Command.Empty className="py-8 text-center text-sm text-muted-foreground">
              No results found
            </Command.Empty>

            <Command.Group
              heading="Pages"
              className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted-foreground"
            >
              {PAGES.map((page) => {
                const Icon = page.icon;
                return (
                  <Command.Item
                    key={page.href}
                    value={`${page.name} ${page.keywords}`}
                    onSelect={() => navigate(page.href)}
                    className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-foreground transition-colors aria-selected:bg-accent/10 aria-selected:text-accent"
                  >
                    <Icon className="h-4 w-4 text-muted-foreground" />
                    {page.name}
                  </Command.Item>
                );
              })}
            </Command.Group>

            <Command.Separator className="my-1 h-px bg-border" />

            <Command.Group
              heading="Actions"
              className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted-foreground"
            >
              <Command.Item
                value="toggle theme dark light mode"
                onSelect={() => {
                  setTheme(resolvedTheme === "dark" ? "light" : "dark");
                  setOpen(false);
                }}
                className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-foreground transition-colors aria-selected:bg-accent/10 aria-selected:text-accent"
              >
                {resolvedTheme === "dark" ? (
                  <Sun className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <Moon className="h-4 w-4 text-muted-foreground" />
                )}
                Toggle {resolvedTheme === "dark" ? "Light" : "Dark"} Mode
              </Command.Item>
              <Command.Item
                value="kill switch emergency stop"
                onSelect={() => navigate("/settings")}
                className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-loss transition-colors aria-selected:bg-loss/10"
              >
                <Power className="h-4 w-4" />
                Kill Switch
              </Command.Item>
            </Command.Group>
          </Command.List>

          <div className="flex items-center justify-between border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
            <span>Navigate with ↑↓ · Select with ↵</span>
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-border bg-muted px-1 py-0.5 text-[10px]">⌘</kbd>
              <kbd className="rounded border border-border bg-muted px-1 py-0.5 text-[10px]">K</kbd>
              to toggle
            </span>
          </div>
        </Command>
      </div>
    </div>
  );
}
