import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Panel } from "@/components/admin/ui";
import { signedInUser } from "@/lib/admin/auth";
import { canViewReport } from "@/lib/admin/roles";
import { ADMIN_COOKIE } from "@/lib/admin/session";
import { allCases } from "@/lib/cases/store";

const PAGE_SIZE = 50;
const dateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "Africa/Addis_Ababa",
});

type ActivityProps = PageProps<"/admin/activity">;

async function ActivityList({ searchParams }: ActivityProps) {
  await connection();
  const session = (await cookies()).get(ADMIN_COOKIE)?.value;
  const user = await signedInUser(session);
  if (!user) redirect("/admin/login");

  const { page, reference } = await searchParams;
  const query = typeof reference === "string" ? reference.trim().slice(0, 80) : "";
  const events = (await allCases())
    .filter((report) => canViewReport(user, report) && report.reference.toLowerCase().includes(query.toLowerCase()))
    .flatMap((report) =>
      report.history.map(({ at, actor, action }, index) => ({
        at, actor, action, index, id: report.id, reference: report.reference,
      })),
    )
    .sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id) || b.index - a.index);

  const lastPage = Math.max(1, Math.ceil(events.length / PAGE_SIZE));
  const requestedPage = typeof page === "string" && /^\d+$/.test(page) ? Number(page) : 1;
  const currentPage = Math.max(1, Math.min(lastPage, requestedPage));
  const offset = (currentPage - 1) * PAGE_SIZE;

  function pageHref(nextPage: number) {
    const params = new URLSearchParams({ page: String(nextPage) });
    if (query) params.set("reference", query);
    return `/admin/activity?${params}`;
  }

  return (
    <Panel>
      <form action="/admin/activity" className="mb-5 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm text-admin-secondary">
          Report reference
          <input
            name="reference"
            defaultValue={query}
            maxLength={80}
            className="rounded-lg border border-admin-line bg-admin-canvas px-3 py-2 text-admin-ink"
          />
        </label>
        <button className="rounded-lg bg-brand-blue px-4 py-2 text-sm text-white">Search</button>
        {query && <Link href="/admin/activity" className="px-2 py-2 text-sm text-admin-accent">Clear</Link>}
      </form>
      {events.length === 0 ? (
        <p className="text-sm text-admin-muted">{query ? "No activity matches that reference." : "No report activity has been recorded yet."}</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-admin-line text-admin-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Date and time</th>
                  <th scope="col" className="px-3 py-2 font-medium">Report</th>
                  <th scope="col" className="px-3 py-2 font-medium">Actor</th>
                  <th scope="col" className="px-3 py-2 font-medium">Activity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-admin-line text-admin-ink">
                {events.slice(offset, offset + PAGE_SIZE).map((event) => (
                  <tr key={`${event.id}:${event.index}`}>
                    <td className="whitespace-nowrap px-3 py-3">
                      <time dateTime={event.at}>{dateTime.format(new Date(event.at))}</time>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <Link className="text-admin-accent hover:underline" href={`/admin/cases/${event.id}`}>{event.reference}</Link>
                    </td>
                    <td className="px-3 py-3">{event.actor}</td>
                    <td className="px-3 py-3">{event.action === "Note" ? "Note added" : event.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <nav aria-label="Activity pages" className="mt-4 flex flex-wrap items-center gap-4 text-sm">
            <span className="text-admin-muted">Page {currentPage} of {lastPage}</span>
            {currentPage > 1 && <Link className="text-admin-accent" href={pageHref(currentPage - 1)}>Previous</Link>}
            {currentPage < lastPage && <Link className="text-admin-accent" href={pageHref(currentPage + 1)}>Next</Link>}
          </nav>
        </>
      )}
    </Panel>
  );
}

export default function ActivityPage(props: ActivityProps) {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold text-admin-ink">Activity audit</h1>
        <p className="mt-1 text-sm text-admin-muted">Report activity across the dashboard. Times are shown in Addis Ababa local time.</p>
      </header>
      <Suspense fallback={<Panel><p role="status" className="text-sm text-admin-muted">Loading report activity…</p></Panel>}>
        <ActivityList {...props} />
      </Suspense>
    </div>
  );
}
