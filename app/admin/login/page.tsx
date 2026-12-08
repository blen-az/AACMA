"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, Lock } from "lucide-react";

export default function AdminLogin() {
  const [username, setUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [temporary, setTemporary] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch(temporary ? "/api/admin/password" : "/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(temporary ? { current: password, password: newPassword } : { username, password }),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    setBusy(false);
    if (res?.ok) {
      if (data?.temporary) {
        setTemporary(true);
        return;
      }
      router.replace("/admin");
      router.refresh();
      return;
    }
    if (temporary) {
      setError(data?.error === "unauthorized" ? "Sign in again with your temporary password." : data?.error || "Password could not be changed.");
      return;
    }
    setError(
      res?.status === 503
        ? "Staff sign-in has not been configured."
        : res?.status === 429
          ? "Too many attempts. Please wait a minute."
          : "Incorrect username or password.",
    );
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-admin-navy px-4 py-8 text-admin-ink [color-scheme:light]">
      <form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-admin-line bg-white p-6 shadow-xl shadow-black/25 sm:p-8">
        <div className="flex items-center gap-3 border-b border-admin-line pb-5">
          <span className="grid size-12 shrink-0 place-items-center rounded-lg border border-admin-line bg-white p-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element -- static SVG logo */}
            <img src="/brand/aacma-logo-tight.svg" alt="AACMA logo" className="size-full" />
          </span>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-admin-ink">Operations dashboard</h1>
            <p className="text-sm text-admin-muted">AACMA staff sign-in</p>
          </div>
        </div>
        {temporary ? (
          <p className="mt-6 text-sm text-admin-secondary">Set a new password before opening the dashboard.</p>
        ) : (
          <label className="mt-6 block text-sm text-admin-secondary">
            Username
            <input autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)}
              className="mt-2 w-full rounded-lg border border-admin-line bg-white px-3 py-2.5 text-admin-ink" required />
          </label>
        )}
        <label htmlFor="password" className="mt-4 block text-sm text-admin-secondary">{temporary ? "Temporary password" : "Password"}</label>
        <div className="relative mt-2">
          <Lock className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-admin-muted" aria-hidden />
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-admin-line bg-white py-2.5 pl-9 pr-3 text-admin-ink focus:border-admin-accent"
            required
          />
        </div>
        {temporary && (
          <label className="mt-4 block text-sm text-admin-secondary">
            New password
            <input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
              minLength={12} maxLength={128} className="mt-2 w-full rounded-lg border border-admin-line bg-white px-3 py-2.5 text-admin-ink" required />
          </label>
        )}
        {error && <p className="mt-3 text-sm rounded-md bg-red-50 px-3 py-2 text-red-800" role="alert">{error}</p>}
        <button
          type="submit"
          disabled={busy || !password || (temporary ? newPassword.length < 12 : !username)}
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-admin-accent py-2.5 font-semibold text-white transition-colors hover:bg-brand-blue-hover disabled:opacity-50"
        >
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />} {temporary ? "Set password" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
