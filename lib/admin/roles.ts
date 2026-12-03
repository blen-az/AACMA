import type { CaseRecord, CaseStatus } from "@/lib/cases/types";

export type Role = "super_admin" | "subcity_admin" | "staff";

export type AccountProfile = {
  username: string;
  name: string;
  role: Role;
  subcity: string | null;
};

export const ROLE_LABEL: Record<Role, string> = {
  super_admin: "Super Admin",
  subcity_admin: "Sub-city Admin",
  staff: "Staff",
};

export function canViewReport(user: AccountProfile, report: Pick<CaseRecord, "subcity" | "subcityApprox" | "assignedStaff">) {
  if (user.role === "super_admin") return true;
  return !!user.subcity && user.subcity === report.subcity && !report.subcityApprox &&
    (user.role === "subcity_admin" || user.username === report.assignedStaff);
}

export function canSetStatus(user: AccountProfile, current: CaseStatus, next: CaseStatus) {
  if (current === next) return true;
  if (next === "closed") return user.role !== "staff" && current === "resolved";
  if (user.role !== "staff") return true;
  return (current === "assigned" && next === "in_progress") ||
    ((current === "assigned" || current === "in_progress") && next === "resolved");
}
