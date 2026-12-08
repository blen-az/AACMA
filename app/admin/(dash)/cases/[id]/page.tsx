"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, Brain, ImageOff, Loader2, MapPin, Phone, RefreshCw, User } from "lucide-react";
import { adminFetch, useAdminData } from "@/components/admin/data";
import { OverdueBadge, Panel, SeverityBadge, StatusBadge, dueIn, fmtDate, timeAgo } from "@/components/admin/ui";
import { canSetStatus } from "@/lib/admin/roles";
import { formatPhone } from "@/lib/complaint/validators";
import { SUBCITY_NAMES, TEAMS } from "@/lib/cases/geo";
import { SLA_HOURS } from "@/lib/cases/sla";
import { SEVERITIES, SEVERITY_LABEL, STATUSES, STATUS_LABEL, type CaseDetail } from "@/lib/cases/types";

type ManagedCase = CaseDetail & { staff: { username: string; name: string }[] };

const select = "w-full rounded-lg border border-admin-line bg-admin-canvas px-3 py-2 text-sm text-admin-secondary focus:border-admin-accent focus:outline-none disabled:opacity-50";
const CATEGORY: Record<string, string> = {
  organic: "Organic", plastic: "Plastic", paper_cardboard: "Paper & cardboard", metal: "Metal", glass: "Glass", textile: "Textile",
  electronic: "Electronic", hazardous: "Hazardous", construction_debris: "Construction debris", mixed_household: "Mixed household", other: "Other",
};

function Map({ lat, lng }: { lat: number; lng: number }) {
  const d = 0.008;
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${lng - d},${lat - d},${lng + d},${lat + d}&layer=mapnik&marker=${lat},${lng}`;
  return (
    <div className="overflow-hidden rounded-lg border border-admin-line">
      <iframe title="Report location" src={src} className="h-56 w-full [filter:invert(0.9)_hue-rotate(180deg)_brightness(0.95)]" loading="lazy" />
      <a href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`} target="_blank" rel="noopener noreferrer" className="block bg-admin-canvas px-3 py-1.5 text-xs text-admin-accent hover:underline">
        Open larger map · {lat.toFixed(5)}, {lng.toFixed(5)}
      </a>
    </div>
  );
}

export default function CaseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { refresh, user } = useAdminData();
  const [c, setC] = useState<ManagedCase | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState("");
  const [rerun, setRerun] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [assessmentError, setAssessmentError] = useState(false);

  const load = useCallback(async () => {
    try {
      setC(await adminFetch<ManagedCase>(`/api/admin/cases/${id}`));
      setLoadError(false);
      setNotFound(false);
    } catch (e) {
      if (String(e).includes("404")) {
        setC(null);
        setNotFound(true);
      }
      else setLoadError(true);
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load + polling while the AI assessment runs
    void load();
    const t = setInterval(() => void load(), 8000);
    return () => clearInterval(t);
  }, [load]);

  async function patch(body: Record<string, unknown>) {
    setSaving(true);
    setSaveMessage(null);
    try {
      setC(await adminFetch<ManagedCase>(`/api/admin/cases/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
      void refresh();
      setSaveMessage({ text: "Changes saved.", error: false });
      return true;
    } catch {
      setSaveMessage({ text: "Changes could not be saved. Please try again.", error: true });
      return false;
    } finally {
      setSaving(false);
    }
  }

  if (notFound) return <p className="text-admin-muted">Case not found. <Link href="/admin/cases" className="text-admin-accent">Back to cases</Link></p>;
  if (!c && loadError) {
    return <p className="text-sm text-amber-800">This report could not be loaded. <button type="button" className="underline" onClick={() => void load()}>Try again</button></p>;
  }
  if (!c) return <p className="flex items-center gap-2 text-admin-muted"><Loader2 className="size-4 animate-spin" aria-hidden /> Loading case…</p>;

  const canManage = user && user.role !== "staff";
  const a = c.assessment;
  const open = c.status !== "resolved" && c.status !== "closed";

  return (
    <div className="space-y-6">
      {loadError && <p role="status" className="text-sm text-amber-800">Report details could not be refreshed. Showing the last loaded version.</p>}
      <Link href="/admin/cases" className="inline-flex items-center gap-1.5 text-sm text-admin-muted hover:text-admin-ink">
        <ArrowLeft className="size-4" aria-hidden /> All reports
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-2xl text-admin-ink">{c.reference}</h1>
          </div>
          <p className="mt-1 text-sm text-admin-muted">Received {fmtDate(c.createdAt)} ({timeAgo(c.createdAt)}) · reported in {c.lang === "am" ? "Amharic" : "English"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SeverityBadge severity={c.severity} source={c.severitySource} />
          <StatusBadge status={c.status} />
          {c.overdue && <OverdueBadge />}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <Panel title="What the resident reported">
            <div className="grid gap-5 md:grid-cols-2">
              <div>
                {c.hasPhoto ? (
                  <a href={`/api/admin/cases/${c.id}/photo`} target="_blank" rel="noopener noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element -- authenticated API image */}
                    <img src={`/api/admin/cases/${c.id}/photo`} alt="Photo submitted with the report" className="max-h-72 w-full rounded-lg border border-admin-line object-cover" />
                  </a>
                ) : (
                  <div className="grid h-48 place-items-center rounded-lg border border-dashed border-admin-line text-sm text-admin-muted">
                    <span className="flex flex-col items-center gap-2"><ImageOff className="size-6" aria-hidden />No photo</span>
                  </div>
                )}
              </div>
              <div className="space-y-4 text-sm">
                <div>
                  <div className="text-xs text-admin-muted">Citizen&apos;s description</div>
                  <p className="mt-1 whitespace-pre-wrap text-admin-ink" lang={c.lang}>{c.description}</p>
                </div>
                <div>
                  <div className="text-xs text-admin-muted">Location</div>
                  <p className="mt-1 flex gap-1.5 text-admin-ink">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-admin-accent" aria-hidden />
                    <span lang={c.lang}>
                      {c.location.text ?? (c.location.lat !== undefined && c.location.lng !== undefined ? "Location shared from their device" : "Location not provided")}
                      {c.location.accuracy ? <span className="text-admin-muted"> · ±{c.location.accuracy} m</span> : null}
                    </span>
                  </p>
                </div>
                <div>
                  <div className="text-xs text-admin-muted">Resident contact</div>
                  <p className="mt-1 flex items-center gap-1.5 text-admin-ink"><User className="size-4 text-admin-muted" aria-hidden />{c.reporterName || "Name not provided"}</p>
                  {c.reporterPhone && (
                    <a href={`tel:${c.reporterPhone}`} className="mt-1 flex items-center gap-1.5 text-admin-accent hover:underline">
                      <Phone className="size-4" aria-hidden />Call {formatPhone(c.reporterPhone)}
                    </a>
                  )}
                </div>
              </div>
            </div>
            {c.location.lat !== undefined && c.location.lng !== undefined && <div className="mt-5"><Map lat={c.location.lat} lng={c.location.lng} /></div>}
          </Panel>

          <Panel
            title="AI photo review"
            subtitle="Suggests a priority from the photo and description. Staff decide."
            action={
              c.hasPhoto && canManage ? (
                <button
                  type="button"
                  disabled={rerun || c.assessmentStatus === "pending"}
                  onClick={async () => {
                    setRerun(true);
                    setAssessmentError(false);
                    try {
                      await adminFetch<CaseDetail>(`/api/admin/cases/${c.id}/assess`, { method: "POST" });
                      await load();
                      void refresh();
                    } catch {
                      setAssessmentError(true);
                    } finally {
                      setRerun(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-admin-line px-3 py-1.5 text-xs text-admin-secondary transition-colors hover:border-admin-accent hover:text-admin-accent disabled:opacity-50"
                >
                  <RefreshCw className={`size-3.5 ${rerun ? "animate-spin" : ""}`} aria-hidden /> Review photo again
                </button>
              ) : null
            }
          >
            {assessmentError && <p role="status" className="text-sm text-amber-800">The photo review could not be started. You can still set the priority yourself.</p>}
            {(c.assessmentStatus === "pending" || rerun) && (
              <p className="flex items-center gap-2 text-sm text-admin-secondary"><Loader2 className="size-4 animate-spin" aria-hidden /> AI is analysing the photo…</p>
            )}
            {c.assessmentStatus === "error" && !rerun && <p className="text-sm text-admin-muted">The photo could not be reviewed. Try again or set the priority yourself.</p>}
            {c.assessmentStatus === "none" && <p className="text-sm text-admin-muted">There is no photo to review. Use the resident’s description to choose a priority.</p>}
            {a && !rerun && c.assessmentStatus === "done" && (
              <div className="space-y-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Brain className="size-4 text-admin-accent" aria-hidden />
                  <span className="text-admin-muted">Suggested priority</span>
                  <SeverityBadge severity={a.severity} />
                  <span className="text-xs text-admin-muted">confidence {a.confidence} · volume {a.estimated_volume.replace("_", " ")}</span>
                </div>
                <p className="text-admin-ink">{a.scene_summary}</p>
                {a.visible_waste.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {a.visible_waste.map((w, i) => (
                      <span key={i} className={`rounded-full px-2 py-0.5 text-xs ${w.category === "hazardous" ? "bg-red-500/15 text-red-700" : "bg-admin-canvas text-admin-secondary"}`}>
                        {w.item} <span className="text-admin-muted">· {CATEGORY[w.category] ?? w.category}</span>
                      </span>
                    ))}
                  </div>
                )}
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <div className="text-xs text-admin-muted">Why</div>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5 text-admin-secondary">{a.severity_reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
                  </div>
                  {a.risks.length > 0 && (
                    <div>
                      <div className="text-xs text-admin-muted">Risks</div>
                      <ul className="mt-1 space-y-0.5 text-admin-secondary">
                        {a.risks.map((r, i) => <li key={i} className="flex gap-1.5"><AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-700" aria-hidden />{r}</li>)}
                      </ul>
                    </div>
                  )}
                </div>
                <div className="rounded-lg bg-brand-blue/10 p-3">
                  <div className="text-xs text-admin-accent">Suggested action</div>
                  <p className="mt-1 text-admin-ink">{a.recommended_action}</p>
                </div>
              </div>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Manage this report" subtitle="Changes save when you make a selection.">
            <div className="space-y-4 text-sm">
              <label className="block">
                <span className="text-xs text-admin-muted">Cleanup status</span>
                <select className={`${select} mt-1`} value={c.status} disabled={saving || !user} onChange={(e) => void patch({ status: e.target.value })}>
                  {STATUSES.filter((s) => s === c.status || (user && canSetStatus(user, c.status, s))).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </select>
                <span className="mt-1 block text-xs text-admin-muted">Use In progress when work starts and Resolved when the cleanup is complete.</span>
              </label>
              <label className="block">
                <span className="text-xs text-admin-muted">Responsible team</span>
                <select className={`${select} mt-1`} value={c.assignedTo ?? ""} disabled={saving || !canManage} onChange={(e) => void patch({ assignedTo: e.target.value || null })}>
                  <option value="">Not assigned</option>
                  {TEAMS.filter((t) => user?.role === "super_admin" || t === c.assignedTo || t === `${user?.subcity} cleansing team`).map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                <span className="mt-1 block text-[11px] text-admin-muted">Choose the team responsible for following up on this report.</span>
              </label>
              <label className="block">
                <span className="text-xs text-admin-muted">Sub-city {c.subcityApprox && <span className="text-admin-muted">(suggested from GPS — please confirm)</span>}</span>
                <select className={`${select} mt-1`} value={c.subcity ?? ""} disabled={saving || user?.role !== "super_admin"} onChange={(e) => void patch({ subcity: e.target.value || null })}>
                  <option value="">Not set</option>
                  {SUBCITY_NAMES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              {user?.role === "super_admin" && c.subcityApprox && (
                <button type="button" disabled={saving} onClick={() => void patch({ subcity: c.subcity })}
                  className="text-sm text-admin-accent underline">Confirm suggested sub-city</button>
              )}
              {canManage && c.subcity && !c.subcityApprox && (
                <label className="block">
                  <span className="text-xs text-admin-muted">Assigned staff member</span>
                  <select className={`${select} mt-1`} value={c.assignedStaff ?? ""} disabled={saving}
                    onChange={(e) => void patch({ assignedStaff: e.target.value || null })}>
                    <option value="">Unassigned</option>
                    {c.assignedStaff && !c.staff.some((person) => person.username === c.assignedStaff) && (
                      <option value={c.assignedStaff}>{c.assignedStaff} (inactive)</option>
                    )}
                    {c.staff.map((person) => <option key={person.username} value={person.username}>{person.name}</option>)}
                  </select>
                </label>
              )}
              <label className="block">
                <span className="text-xs text-admin-muted">Priority {c.severitySource === "ai" && <span className="text-admin-muted">(AI suggestion — change to override)</span>}</span>
                <select className={`${select} mt-1`} value={c.severity ?? ""} disabled={saving || !canManage} onChange={(e) => e.target.value && void patch({ severity: e.target.value })}>
                  {!c.severity && <option value="">Pending</option>}
                  {SEVERITIES.map((s) => <option key={s} value={s}>{SEVERITY_LABEL[s]} — target {SLA_HOURS[s]} h</option>)}
                </select>
              </label>
              <div className={`rounded-lg border p-3 ${c.overdue ? "border-red-400/40 bg-red-500/10" : "border-admin-line bg-admin-canvas"}`}>
                <div className="text-xs text-admin-muted">Cleanup deadline</div>
                <div className={`mt-0.5 ${c.overdue ? "text-red-700" : "text-admin-ink"}`}>
                  {open ? (c.dueAt ? `${fmtDate(c.dueAt)} · ${dueIn(c.dueAt)}` : "Set once priority is known") : STATUS_LABEL[c.status] + (c.resolvedAt ? ` · ${fmtDate(c.resolvedAt)}` : "")}
                </div>
              </div>
              <p role="status" className={saveMessage?.error ? "text-amber-800" : "text-admin-muted"}>{saving ? "Saving changes…" : saveMessage?.text}</p>
            </div>
          </Panel>

          <Panel title="Updates and notes" subtitle="Keep a record of calls, site visits, and cleanup progress.">
            <form
              className="mb-5 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!note.trim()) return;
                void patch({ note }).then((saved) => { if (saved) setNote(""); });
              }}
            >
              <label className="sr-only" htmlFor="note">Add a note</label>
              <input id="note" disabled={saving} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note for the team…" className="min-w-0 flex-1 rounded-lg border border-admin-line bg-admin-canvas px-3 py-2 text-sm text-admin-ink focus:border-admin-accent focus:outline-none" />
              <button type="submit" disabled={saving || !note.trim()} className="rounded-lg bg-brand-blue px-3 py-2 text-sm text-white transition-colors hover:bg-brand-blue-hover disabled:opacity-50">Add</button>
            </form>
            {saveMessage?.error && <p className="mb-3 text-sm text-amber-800">{saveMessage.text}</p>}
            {c.history.length === 0 && <p className="text-sm text-admin-muted">No updates have been recorded yet.</p>}
            <ol className="relative space-y-4 border-l border-admin-line pl-5">
              {[...c.history].reverse().map((h, i) => (
                <li key={i} className="relative">
                  <span className={`absolute -left-[25px] top-1.5 size-2.5 rounded-full border-2 border-white ${h.actor.startsWith("AI") ? "bg-admin-accent" : h.actor === "Citizen" ? "bg-brand-green-text" : "bg-slate-400"}`} />
                  <div className="text-sm text-admin-ink">{h.action}</div>
                  {h.note && <div className="mt-0.5 text-sm text-admin-secondary">{h.note}</div>}
                  <div className="text-xs text-admin-muted">{h.actor} · {fmtDate(h.at)}</div>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
    </div>
  );
}
