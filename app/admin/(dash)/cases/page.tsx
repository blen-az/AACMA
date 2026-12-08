"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { ImageIcon, Loader2, Search } from "lucide-react";
import { useAdminData } from "@/components/admin/data";
import { OverdueBadge, SeverityBadge, StatusBadge, dueIn, timeAgo } from "@/components/admin/ui";
import { SUBCITY_NAMES } from "@/lib/cases/geo";
import { SEVERITIES, SEVERITY_LABEL, STATUSES, STATUS_LABEL } from "@/lib/cases/types";

const SEV_RANK = { urgent: 0, high: 1, medium: 2, low: 3 } as const;
const select = "min-w-0 rounded-md border border-admin-line bg-white px-3 py-2 text-sm text-admin-secondary focus:border-admin-accent";

function CasesTable() {
  const { cases, error, user } = useAdminData();
  const params = useSearchParams();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState(params.get("status") ?? "open");
  const [severity, setSeverity] = useState(params.get("severity") ?? "");
  const [subcity, setSubcity] = useState(params.get("subcity") ?? "");
  const [assignment, setAssignment] = useState(params.get("assignment") ?? "");
  const [sort, setSort] = useState<"newest" | "priority" | "due">("newest");

  const rows = useMemo(() => {
    if (!cases) return [];
    const term = q.trim().toLowerCase();
    return cases
      .filter((c) =>
        status === "open" ? c.status !== "resolved" && c.status !== "closed" : status === "overdue" ? c.overdue : !status || c.status === status,
      )
      .filter((c) => !severity || c.severity === severity)
      .filter((c) => !assignment || (assignment === "unassigned" ? !c.assignedTo : Boolean(c.assignedTo)))
      .filter((c) => !subcity || (subcity === "review" ? !c.subcity || c.subcityApprox : (c.subcity ?? "Unassigned") === subcity))
      .filter((c) => !term || [c.reference, c.description, c.location.text, c.subcity, c.assignedTo].some((v) => v?.toLowerCase().includes(term)))
      .sort((a, b) =>
        sort === "priority"
          ? (SEV_RANK[a.severity ?? "low"] ?? 4) - (SEV_RANK[b.severity ?? "low"] ?? 4) || b.createdAt.localeCompare(a.createdAt)
          : sort === "due"
            ? (a.dueAt ?? "9").localeCompare(b.dueAt ?? "9")
            : b.createdAt.localeCompare(a.createdAt),
      );
  }, [cases, q, status, severity, subcity, assignment, sort]);

  if (!cases && error) return null;
  if (!cases) return <p className="flex items-center gap-2 text-admin-muted"><Loader2 className="size-4 animate-spin" aria-hidden /> Loading cases…</p>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl text-admin-ink">Reports</h1>
        <p className="mt-1 text-sm text-admin-muted">Showing {rows.length} of {cases.length} reports.</p>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-xl border border-admin-line bg-white p-3 shadow-xs sm:grid-cols-3 2xl:grid-cols-[minmax(14rem,2fr)_repeat(5,minmax(0,1fr))]">
        <label className="relative col-span-2 min-w-0 sm:col-span-3 2xl:col-span-1">
          <span className="sr-only">Search</span>
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-admin-muted" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search reference, place, description…" className={`${select} w-full pl-9`} />
        </label>
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={`${select} w-full`}>
          <option value="open">All open</option>
          <option value="overdue">Overdue</option>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <select aria-label="Priority" value={severity} onChange={(e) => setSeverity(e.target.value)} className={`${select} w-full`}>
          <option value="">All priorities</option>
          {SEVERITIES.map((s) => <option key={s} value={s}>{SEVERITY_LABEL[s]}</option>)}
        </select>
        <select aria-label="Sub-city" value={subcity} onChange={(e) => setSubcity(e.target.value)} className={`${select} w-full`}>
          <option value="">All sub-cities</option>
          {user?.role === "super_admin" && <option value="review">Needs sub-city review</option>}
          {[...SUBCITY_NAMES, "Unassigned"].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select aria-label="Team assignment" value={assignment} onChange={(e) => setAssignment(e.target.value)} className={`${select} w-full`}>
          <option value="">Any team assignment</option>
          <option value="unassigned">Unassigned</option>
          <option value="assigned">Assigned</option>
        </select>
        <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className={`${select} w-full`}>
          <option value="newest">Newest first</option>
          <option value="priority">Priority</option>
          <option value="due">Due soonest</option>
        </select>
      </div>

      <section aria-label="Report results" className="overflow-hidden rounded-xl border border-admin-line bg-white shadow-xs">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable reports table">
          <table className="w-full min-w-[30rem] text-left text-sm">
            <thead className="border-b border-admin-line bg-admin-canvas text-xs text-admin-secondary">
              <tr>
                <th className="px-4 py-3 font-semibold">Reference</th>
                <th className="px-4 py-3 font-semibold">Problem</th>
                <th className="hidden px-4 py-3 font-semibold xl:table-cell">Sub-city</th>
                <th className="px-4 py-3 font-semibold">Priority</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="hidden px-4 py-3 font-semibold xl:table-cell">Assigned team</th>
                <th className="px-4 py-3 font-semibold">Deadline</th>
                <th className="hidden px-4 py-3 font-semibold lg:table-cell">Received</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-admin-line">
              {rows.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => router.push(`/admin/cases/${c.id}`)}
                  className="cursor-pointer transition-colors hover:bg-admin-canvas"
                >
                  <td className="px-4 py-3">
                    <Link href={`/admin/cases/${c.id}`} className="font-mono font-medium text-admin-accent hover:underline" onClick={(e) => e.stopPropagation()}>
                      {c.reference}
                    </Link>
                    {c.hasPhoto && <ImageIcon className="mt-1 size-3.5 text-admin-muted" aria-label="Has photo" />}
                  </td>
                  <td className="max-w-xs px-4 py-3">
                    <p className="truncate text-admin-secondary">{c.description}</p>
                    <p className="truncate text-xs text-admin-muted">{c.location.text ?? (c.location.lat ? "GPS location" : "")}</p>
                    <p className="mt-1 text-xs text-admin-muted xl:hidden">{c.subcity ?? "Sub-city not set"} · {c.assignedTo ?? "Unassigned"}</p>
                  </td>
                  <td className="hidden px-4 py-3 text-admin-secondary xl:table-cell">
                    {c.subcity ?? <span className="text-admin-muted">—</span>}
                    {c.subcityApprox && <span className="ml-1 text-[10px] text-admin-muted">approx.</span>}
                  </td>
                  <td className="px-4 py-3"><SeverityBadge severity={c.severity} source={c.severitySource} /></td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-start gap-1">
                      <StatusBadge status={c.status} />
                      {c.overdue && <OverdueBadge />}
                    </div>
                  </td>
                  <td className="hidden px-4 py-3 text-xs text-admin-secondary xl:table-cell">{c.assignedTo ?? "Unassigned"}</td>
                  <td className={`whitespace-nowrap px-4 py-3 text-xs tabular-nums ${c.overdue ? "text-red-700" : "text-admin-muted"}`}>
                    {c.status === "resolved" || c.status === "closed" ? "Done" : dueIn(c.dueAt)}
                  </td>
                  <td className="hidden whitespace-nowrap px-4 py-3 text-xs text-admin-muted lg:table-cell">{timeAgo(c.createdAt)}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-admin-muted">{cases.length ? "No reports match these filters. Try changing the status or search." : "No reports have been submitted yet."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default function CasesPage() {
  return (
    <Suspense fallback={null}>
      <CasesTable />
    </Suspense>
  );
}
