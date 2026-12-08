import { listAccounts, normalizeUsername } from "@/lib/admin/accounts";
import { requestUser } from "@/lib/admin/auth";
import { canSetStatus, canViewReport, type AccountProfile } from "@/lib/admin/roles";
import { SUBCITY_NAMES, TEAMS } from "@/lib/cases/geo";
import { getCase, toDetail, updateCase, type CasePatch } from "@/lib/cases/store";
import { SEVERITIES, STATUSES, type CaseRecord, type CaseStatus, type Severity } from "@/lib/cases/types";

function error(status: number, code: string) {
  return Response.json({ error: code }, { status });
}

async function detail(report: CaseRecord, user: AccountProfile) {
  const staff = report.subcity && !report.subcityApprox && user.role !== "staff" ? (await listAccounts())
    .filter((account) => account.role === "staff" && account.subcity === report.subcity && !account.disabled)
    .map(({ username, name }) => ({ username, name })) : [];
  return Response.json({ ...toDetail(report), staff });
}

export async function GET(request: Request, ctx: RouteContext<"/api/admin/cases/[id]">) {
  const user = await requestUser(request);
  if (!user) return error(401, "unauthorized");
  const c = await getCase((await ctx.params).id);
  if (!c || !canViewReport(user, c)) return error(404, "not_found");
  return detail(c, user);
}

export async function PATCH(request: Request, ctx: RouteContext<"/api/admin/cases/[id]">) {
  const user = await requestUser(request);
  if (!user) return error(401, "unauthorized");
  const { id } = await ctx.params;
  const current = await getCase(id);
  if (!current || !canViewReport(user, current)) return error(404, "not_found");
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return error(400, "bad_request");

  const patch: CasePatch = {};
  if (typeof body.status === "string" && STATUSES.includes(body.status as CaseStatus)) patch.status = body.status as CaseStatus;
  if (typeof body.severity === "string" && SEVERITIES.includes(body.severity as Severity)) patch.severity = body.severity as Severity;
  if (body.assignedTo === null || TEAMS.includes(body.assignedTo)) patch.assignedTo = body.assignedTo;
  if (body.subcity === null || SUBCITY_NAMES.includes(body.subcity)) patch.subcity = body.subcity;
  if (typeof body.note === "string") patch.note = body.note;
  if (body.assignedStaff === null) patch.assignedStaff = null;
  else if (body.assignedStaff !== undefined) {
    const username = normalizeUsername(body.assignedStaff);
    if (!username) return error(400, "invalid_staff");
    patch.assignedStaff = username;
  }

  const changesManagement = patch.severity !== undefined || patch.assignedTo !== undefined ||
    patch.assignedStaff !== undefined || patch.subcity !== undefined;
  if (user.role === "staff" && changesManagement) return error(403, "forbidden");
  if (user.role !== "super_admin" && patch.subcity !== undefined) return error(403, "forbidden");
  if (user.role === "subcity_admin" && patch.assignedTo && patch.assignedTo !== `${user.subcity} cleansing team`) {
    return error(403, "forbidden");
  }
  if (patch.status && !canSetStatus(user, current.status, patch.status)) return error(403, "forbidden");

  const subcity = patch.subcity === undefined ? current.subcity : patch.subcity;
  if (patch.assignedStaff && (!subcity || (patch.subcity === undefined && current.subcityApprox) ||
    !(await listAccounts()).some((account) => account.username === patch.assignedStaff &&
      account.role === "staff" && account.subcity === subcity && !account.disabled))) return error(400, "invalid_staff");

  const updated = await updateCase(id, patch, `${user.name} (@${user.username})`, (report) =>
    canViewReport(user, report) &&
    (!patch.status || canSetStatus(user, report.status, patch.status)) &&
    (!patch.assignedStaff || patch.subcity !== undefined || (report.subcity === subcity && !report.subcityApprox)));
  if (!updated) return error(409, "report_changed");
  return detail(updated, user);
}
