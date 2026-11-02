"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Bell, User, Moon, Sun, Search, LogOut, Settings, Brain } from "lucide-react";
import type { ServiceHealth } from "@/types/trading";
import { ModeBadge } from "./ModeBadge";
import { HealthDot } from "./HealthDot";
import { AgentStatusButton } from "./AgentStatusButton";
import { Tooltip } from "@/components/ui/Tooltip";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/DropdownMenu";
import { useTheme } from "@/providers/ThemeProvider";
import { useAuth } from "@/providers/AuthProvider";

interface HeaderProps {
  systemHealth: ServiceHealth;
  unreadAlerts: number;
}

export function Header({ systemHealth, unreadAlerts }: HeaderProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const router = useRouter();
  const { user, logout } = useAuth();

  return (
    <header className="fixed top-0 left-0 right-0 z-40 flex h-[var(--header-height)] items-center justify-between border-b border-[var(--glass-border)] bg-[var(--bg-glass)] backdrop-blur-xl px-4">
      {/* Left: Logo + Health + Mode */}
      <div className="flex items-center gap-4">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent text-accent-foreground font-bold text-sm shadow-[var(--shadow-sm)] transition-all duration-300 group-hover:shadow-[var(--glow-accent)] group-hover:scale-105">
            RB
          </div>
          <span className="text-lg font-bold tracking-tight hidden sm:inline gradient-text">
            Altoguarda
          </span>
        </Link>
        <div className="h-4 w-px bg-border" />
        <Tooltip content={`System: ${systemHealth.toLowerCase()}`}>
          <span>
            <HealthDot status={systemHealth} />
          </span>
        </Tooltip>
        <ModeBadge />
        <div className="h-4 w-px bg-border" />
        <AgentStatusButton />
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-1">
        {/* ⌘K Search hint */}
        <Tooltip content="Search (⌘K)">
          <button
            onClick={() =>
              document.dispatchEvent(
                new KeyboardEvent("keydown", { key: "k", metaKey: true })
              )
            }
            className="hidden sm:flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground transition-all duration-200 hover:bg-muted/60 hover:text-foreground"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Search…</span>
            <kbd className="ml-2 rounded border border-border bg-background px-1 py-0.5 text-[10px] font-medium">
              ⌘K
            </kbd>
          </button>
        </Tooltip>

        {/* Theme toggle */}
        <Tooltip content={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} mode`}>
          <button
            onClick={() =>
              setTheme(resolvedTheme === "dark" ? "light" : "dark")
            }
            className="relative rounded-xl p-2 text-muted-foreground transition-all duration-200 hover:bg-muted/60 hover:text-foreground active:scale-95"
            aria-label="Toggle dark mode"
          >
            {resolvedTheme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </Tooltip>

        {/* Alerts */}
        <Tooltip content={`${unreadAlerts} unread alert${unreadAlerts !== 1 ? "s" : ""}`}>
          <Link
            href="/alerts"
            className="relative rounded-xl p-2 text-muted-foreground transition-all duration-200 hover:bg-muted/60 hover:text-foreground active:scale-95"
            aria-label={`${unreadAlerts} unread alerts`}
          >
            <Bell className="h-4 w-4" />
            {unreadAlerts > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-loss text-[10px] font-bold text-white shadow-sm animate-soft-pulse">
                {unreadAlerts > 9 ? "9+" : unreadAlerts}
              </span>
            )}
          </Link>
        </Tooltip>

        {/* User dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className="rounded-xl p-1.5 text-muted-foreground transition-all duration-200 hover:bg-muted/60 hover:text-foreground active:scale-95"
              aria-label="User menu"
            >
              {user?.image ? (
                <Image
                  src={user.image}
                  alt={user.name ?? "User"}
                  width={24}
                  height={24}
                  className="rounded-full ring-1 ring-border"
                />
              ) : (
                <User className="h-4 w-4" />
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {user?.name && (
              <DropdownMenuLabel>{user.name}</DropdownMenuLabel>
            )}
            {!user?.name && <DropdownMenuLabel>Account</DropdownMenuLabel>}
            <DropdownMenuItem onSelect={() => router.push("/settings")}>
              <Settings className="h-4 w-4 text-muted-foreground" />
              Settings
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => router.push("/reflections")}>
              <Brain className="h-4 w-4 text-muted-foreground" />
              Reflections
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => logout()}>
              <LogOut className="h-4 w-4 text-muted-foreground" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
