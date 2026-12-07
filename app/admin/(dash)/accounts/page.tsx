"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useAdminData } from "@/components/admin/data";
import { Panel } from "@/components/admin/ui";
import { ROLE_LABEL, type AccountProfile } from "@/lib/admin/roles";
import { SUBCITY_NAMES } from "@/lib/cases/geo";

type ListedAccount = AccountProfile & { disabled: boolean };
const input = "mt-1 w-full rounded-lg border border-admin-line bg-admin-canvas px-3 py-2 text-admin-ink";
const button = "rounded-lg border border-admin-line bg-admin-canvas px-3 py-2 text-sm text-admin-ink disabled:opacity-50";

async function fetchAccounts(signal?: AbortSignal): Promise<ListedAccount[]> {
  const response = await fetch("/api/admin/accounts", { cache: "no-store", signal });
  if (!response.ok) throw new Error("Staff accounts could not be loaded.");
  return (await response.json()).accounts;
}

export default function AccountsPage() {
  const { user } = useAdminData();
  const [accounts, setAccounts] = useState<ListedAccount[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<{ username: string; password: string } | null>(null);
  const mayManage = !!user && user.role !== "staff";

  useEffect(() => {
    if (!mayManage) return;
    const controller = new AbortController();
    void fetchAccounts(controller.signal)
      .then((items) => { if (!controller.signal.aborted) setAccounts(items); })
      .catch(() => { if (!controller.signal.aborted) setError("Staff accounts could not be loaded."); });
    return () => controller.abort();
  }, [mayManage]);

  async function save(method: "POST" | "PATCH", values: Record<string, unknown>, form?: HTMLFormElement) {
    setBusy(true);
    setError("");
    setIssued(null);
    try {
      const response = await fetch("/api/admin/accounts", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "The account could not be saved.");
      if (data.password) setIssued({ username: String(data.account?.username ?? values.username), password: data.password });
      form?.reset();
      setAccounts(await fetchAccounts());
    } catch (error) {
      setError(error instanceof Error ? error.message : "The account could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    void save("POST", Object.fromEntries(new FormData(form)), form);
  }

  if (!user) return <p role="status">Loading staff access…</p>;
  if (!mayManage) return <p>You do not have access to staff accounts.</p>;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold text-admin-ink">Staff accounts</h1>
      {error && <p role="alert" className="text-amber-800">{error}</p>}
      {issued && (
        <Panel title="Temporary sign-in details">
          <p className="text-sm text-admin-secondary">Give these details directly to the account holder. They will choose a new password when they sign in.</p>
          <p className="mt-2 font-mono text-admin-ink">{issued.username} / {issued.password}</p>
          <button type="button" className={`${button} mt-3`} onClick={() => setIssued(null)}>Hide details</button>
        </Panel>
      )}
      <Panel title="Create an account">
        <form onSubmit={create} className="grid gap-4 text-sm text-admin-secondary sm:grid-cols-2">
          <label>Full name<input name="name" className={input} required maxLength={100} /></label>
          <label>Username<input name="username" className={input} required minLength={3} maxLength={40} pattern="[A-Za-z][A-Za-z0-9_\-]*" /></label>
          {user.role === "super_admin" ? (
            <>
              <label>Role<select name="role" className={input}><option value="subcity_admin">Sub-city Admin</option><option value="staff">Staff</option></select></label>
              <label>Sub-city<select name="subcity" className={input} required defaultValue=""><option value="" disabled>Choose a sub-city</option>{SUBCITY_NAMES.map((city) => <option key={city}>{city}</option>)}</select></label>
            </>
          ) : <input type="hidden" name="role" value="staff" />}
          <div><button type="submit" className={button} disabled={busy}>Create account</button></div>
        </form>
      </Panel>
      <Panel title="Account list">
        {accounts.length === 0 && <p className="text-sm text-admin-muted">No staff accounts to show.</p>}
        <ul className="divide-y divide-admin-line">
          {accounts.map((account) => (
            <li key={account.username} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="text-admin-ink">{account.name} <span className="text-sm text-admin-muted">@{account.username}</span></p>
                <p className="text-sm text-admin-muted">{ROLE_LABEL[account.role]} · {account.subcity}{account.disabled ? " · Disabled" : ""}</p>
              </div>
              {!account.disabled && (
                <div className="flex gap-2">
                  <button type="button" className={button} disabled={busy} onClick={() => void save("PATCH", { username: account.username, action: "reset" })}>Reset password</button>
                  <button type="button" className={button} disabled={busy} onClick={() => {
                    if (window.confirm(`Disable ${account.name}'s account?`)) void save("PATCH", { username: account.username, action: "disable" });
                  }}>Disable account</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
