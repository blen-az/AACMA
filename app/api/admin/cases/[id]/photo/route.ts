import { requestUser } from "@/lib/admin/auth";
import { canViewReport } from "@/lib/admin/roles";
import { getCase, getPhoto } from "@/lib/cases/store";

export async function GET(request: Request, ctx: RouteContext<"/api/admin/cases/[id]/photo">) {
  const user = await requestUser(request);
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { id } = await ctx.params;
  const report = await getCase(id);
  if (!report || !canViewReport(user, report)) return new Response("Not found", { status: 404 });
  const photo = await getPhoto(id);
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(photo.base64, "base64"), {
    headers: { "Content-Type": photo.mimeType, "Cache-Control": "private, no-store" },
  });
}
