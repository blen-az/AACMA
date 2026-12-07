"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { AlertTriangle, ChevronRight, ExternalLink, FolderKanban, History, LayoutDashboard, LogOut, Menu, MessageSquare, Users, X } from "lucide-react";
import { ROLE_LABEL } from "@/lib/admin/roles";
import { AdminDataProvider, useAdminData } from "./data";

const NAV = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/cases", label: "Reports", icon: FolderKanban },
  { href: "/admin/escalations", label: "Deadlines", icon: AlertTriangle },
  { href: "/admin/activity", label: "Activity audit", icon: History },
  { href: "/admin/messages", label: "Messages", icon: MessageSquare },
  { href: "/admin/accounts", label: "Staff accounts", icon: Users },
];

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { cases, user } = useAdminData();
  const overdue = cases?.filter((c) => c.overdue).length ?? 0;
  return (
    <nav className="flex h-full flex-col gap-1 overflow-y-auto px-3 py-4" aria-label="Admin">
      <Link href="/admin" className="mb-4 flex min-h-12 items-center gap-3 rounded-lg px-2 pr-9 lg:pr-2" onClick={onNavigate}>
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white p-1.5">
          {/* eslint-disable-next-line @next/next/no-img-element -- static SVG logo */}
          <img src="/brand/aacma-logo-tight.svg" alt="" className="size-full" />
        </span>
        <span>
          <span className="block text-sm font-semibold tracking-wide text-admin-ink">AACMA</span>
          <span className="block text-xs text-admin-muted">Operations dashboard</span>
        </span>
      </Link>
      {NAV.filter(({ href }) => href !== "/admin/accounts" || (user && user.role !== "staff")).map(({ href, label, icon: Icon }) => {
        const active = href === "/admin" ? pathname === "/admin" : (pathname === href || pathname.startsWith(href + "/"));
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${active ? "bg-admin-accent/10 text-admin-accent" : "text-admin-secondary hover:bg-admin-canvas hover:text-admin-ink"}`}
          >
            <Icon className={`size-4 ${active ? "text-admin-accent" : "text-admin-muted"}`} aria-hidden />
            {label}
            {href === "/admin/escalations" && overdue > 0 && (
              <span className="ml-auto rounded-full bg-red-100 px-2 text-xs tabular-nums text-red-800">{overdue}</span>
            )}
          </Link>
        );
      })}
      <div className="mt-auto space-y-1 border-t border-admin-line pt-3">
        <Link href="/" target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-admin-muted transition-colors hover:bg-admin-canvas hover:text-admin-ink">
          <ExternalLink className="size-4" aria-hidden /> Public website
        </Link>
        <button
          type="button"
          onClick={async () => {
            await fetch("/api/admin/login", { method: "DELETE" });
            router.replace("/admin/login");
            router.refresh();
          }}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-admin-muted transition-colors hover:bg-admin-canvas hover:text-admin-ink"
        >
          <LogOut className="size-4" aria-hidden /> Sign out
        </button>
      </div>
    </nav>
  );
}

function ReportLoadError() {
  const { cases, error, refresh } = useAdminData();
  if (!error) return null;

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">
      <p>{cases ? "Reports could not be refreshed. Showing the last loaded results." : "Reports could not be loaded."}</p>
      <button type="button" onClick={() => void refresh()} className="font-medium underline underline-offset-4">Try again</button>
    </div>
  );
}

function WorkspaceHeader({ open, onMenu }: { open: boolean; onMenu: () => void }) {
  const pathname = usePathname();
  const { user } = useAdminData();
  const section = NAV.find(({ href }) => href !== "/admin" && (pathname === href || pathname.startsWith(href + "/")))?.label ?? "Overview";
  return (
    <div className="sticky top-0 z-30 border-b border-admin-line bg-white">
      <div className="mx-auto flex min-h-16 max-w-[96rem] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <button type="button" className="grid size-9 shrink-0 place-items-center rounded-lg border border-admin-line text-admin-ink lg:hidden" onClick={onMenu} aria-label="Open navigation" aria-expanded={open}>
            <Menu className="size-4" aria-hidden />
          </button>
          <span className="hidden text-admin-muted sm:inline">Operations</span>
          <ChevronRight className="hidden size-3.5 text-admin-muted sm:block" aria-hidden />
          <span className="truncate font-semibold text-admin-ink">{section}</span>
        </div>
        {user && (
          <div className="flex min-w-0 items-center gap-2.5">
            <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-admin-accent/10 text-xs font-semibold text-admin-accent">
              {user.name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join("")}
            </span>
            <div className="min-w-0 leading-tight">
              <p className="max-w-36 truncate text-sm font-semibold text-admin-ink sm:max-w-56">{user.name}</p>
              <p className="max-w-40 truncate text-xs text-admin-muted sm:max-w-56">{ROLE_LABEL[user.role]}{user.subcity && ` · ${user.subcity}`}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <AdminDataProvider>
      <div className="flex min-h-dvh bg-admin-canvas text-admin-ink [color-scheme:light]">
        <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 border-r border-admin-line bg-white lg:block">
          <Sidebar />
        </aside>
        {open && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} aria-hidden />
            <aside className="absolute inset-y-0 left-0 w-72 max-w-[calc(100%-2rem)] animate-panel bg-white shadow-xl">
              <button type="button" className="absolute right-3 top-6 rounded-md p-1.5 text-admin-muted hover:bg-admin-canvas" onClick={() => setOpen(false)} aria-label="Close menu">
                <X className="size-5" aria-hidden />
              </button>
              <Sidebar onNavigate={() => setOpen(false)} />
            </aside>
          </div>
        )}
        <div className="min-w-0 flex-1">
          <WorkspaceHeader open={open} onMenu={() => setOpen(true)} />
          <main className="mx-auto max-w-[96rem] px-4 py-6 sm:px-6 lg:px-8 lg:py-8 [&_h1]:font-semibold [&_h1]:tracking-tight lg:[&_h1]:text-[2rem] lg:[&_h1]:leading-tight">
            <ReportLoadError />
            {children}
          </main>
        </div>
      </div>
    </AdminDataProvider>
  );
}
