import { describe, expect, it } from "vitest";
import { canSetStatus, canViewReport, type AccountProfile } from "@/lib/admin/roles";

const staff: AccountProfile = { username: "hana", name: "Hana", role: "staff", subcity: "Bole" };
const manager: AccountProfile = { ...staff, username: "manager", role: "subcity_admin" };
const central: AccountProfile = { ...manager, role: "super_admin", subcity: null };

describe("report access by account", () => {
  it("queues unresolved routing for the Super Admin", () => {
    const suggested = { subcity: "Bole", subcityApprox: true, assignedStaff: "hana" };
    expect(canViewReport(central, suggested)).toBe(true);
    expect(canViewReport(manager, suggested)).toBe(false);
    expect(canViewReport(staff, suggested)).toBe(false);
    expect(canViewReport(manager, { ...suggested, subcity: null, subcityApprox: false })).toBe(false);
  });

  it("limits sub-city admins to their own reports and staff to their assignments", () => {
    const report = { subcity: "Bole", subcityApprox: false, assignedStaff: "hana" };
    expect(canViewReport(staff, report)).toBe(true);
    expect(canViewReport(staff, { ...report, assignedStaff: "another" })).toBe(false);
    expect(canViewReport(manager, { ...report, assignedStaff: null })).toBe(true);
    expect(canViewReport(manager, { ...report, subcity: "Yeka" })).toBe(false);
  });

  it("lets staff resolve assigned work and reserves verified closure for admins", () => {
    expect(canSetStatus(staff, "assigned", "in_progress")).toBe(true);
    expect(canSetStatus(staff, "in_progress", "resolved")).toBe(true);
    expect(canSetStatus(staff, "resolved", "closed")).toBe(false);
    expect(canSetStatus(manager, "in_progress", "closed")).toBe(false);
    expect(canSetStatus(manager, "resolved", "closed")).toBe(true);
  });
});
