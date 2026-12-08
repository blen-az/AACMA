import { profile } from "@/lib/admin/accounts";
import { canViewReport } from "@/lib/admin/roles";
import { requestUser } from "@/lib/admin/auth";
import { allCases, storeKind, toSummary } from "@/lib/cases/store";

export async function GET(request: Request) {
  const user = await requestUser(request);
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const now = Date.now();
  const cases = (await allCases()).filter((report) => canViewReport(user, report));
  return Response.json({ user: profile(user), cases: cases.map((c) => toSummary(c, now)), now: new Date(now).toISOString(), store: await storeKind() });
}
