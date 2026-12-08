"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ChevronRight, MessageSquare, Search, Send } from "lucide-react";
import { adminFetch } from "@/components/admin/data";
import { ROLE_LABEL, type AccountProfile } from "@/lib/admin/roles";
import type { Message } from "@/lib/admin/messages";

type Directory = { username: string; contacts: AccountProfile[] };
type History = { messages: Message[]; hasOlder: boolean };

const endpoint = "/api/admin/messages";
const button = "rounded-lg border border-admin-line px-3 py-2 text-sm text-admin-ink hover:bg-admin-canvas disabled:opacity-50";
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function mergeMessages(current: Message[], incoming: Message[]) {
  const byId = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => a.id < b.id ? -1 : a.id === b.id ? 0 : 1);
}

function ContactAvatar({ name }: { name: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join("").toUpperCase();
  return <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-100 text-xs font-semibold text-admin-accent">{initials}</span>;
}

function Conversation({ peer, username }: { peer: AccountProfile; username: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [hasOlder, setHasOlder] = useState<boolean | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [unavailable, setUnavailable] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const url = `${endpoint}?peer=${encodeURIComponent(peer.username)}`;

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        if (document.visibilityState === "visible") {
          const data = await adminFetch<History>(url, { signal: controller.signal });
          if (controller.signal.aborted) return;
          setMessages((current) => mergeMessages(current, data.messages));
          setHasOlder((current) => current ?? data.hasOlder);
          setUnavailable(false);
          setLoadError("");
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof Error && error.message === "404") {
          setMessages([]);
          setHasOlder(null);
          setUnavailable(true);
          setLoadError("This contact is unavailable.");
        } else {
          setLoadError("Messages could not refresh. Retrying automatically.");
        }
      }
      if (!controller.signal.aborted) timer = setTimeout(refresh, 5000);
    }
    void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [url]);

  useEffect(() => {
    if (followLatest.current && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages]);

  async function loadOlder() {
    const first = messages[0];
    if (!first || loadingOlder) return;
    setLoadingOlder(true);
    setActionError("");
    try {
      const data = await adminFetch<History>(`${url}&before=${encodeURIComponent(first.id)}`);
      followLatest.current = false;
      setMessages((current) => mergeMessages(current, data.messages));
      setHasOlder(data.hasOlder);
    } catch {
      setActionError("Older messages could not be loaded.");
    } finally {
      setLoadingOlder(false);
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim() || sending || unavailable) return;
    setSending(true);
    setActionError("");
    try {
      const { message } = await adminFetch<{ message: Message }>(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ peer: peer.username, text }),
      });
      followLatest.current = true;
      setMessages((current) => mergeMessages(current, [message]));
      setText("");
    } catch {
      setActionError("The message could not be sent. Your draft is still available.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-admin-line bg-white shadow-xs" aria-label={`Conversation with ${peer.name}`}>
      <header className="flex items-center gap-3 border-b border-admin-line px-4 py-3 sm:px-5">
        <ContactAvatar name={peer.name} />
        <div className="min-w-0">
          <h2 className="break-words font-semibold text-admin-ink">{peer.name}</h2>
          <p className="text-sm text-admin-muted">{ROLE_LABEL[peer.role]}{peer.subcity && ` · ${peer.subcity}`}</p>
        </div>
      </header>
      {loadError && <p className="px-4 pt-3 text-sm text-amber-800" role="status">{loadError}</p>}
      <div
        ref={log}
        className="h-[min(49dvh,34rem)] min-h-40 flex-1 space-y-3 overflow-y-auto bg-slate-50/80 px-4 py-4 sm:px-5"
        role="log"
        aria-label="Conversation history"
        onScroll={(event) => {
          const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
          followLatest.current = scrollHeight - scrollTop - clientHeight < 48;
        }}
      >
        {!unavailable && hasOlder && (
          <button className={button} type="button" onClick={() => void loadOlder()} disabled={loadingOlder}>
            {loadingOlder ? "Loading…" : "Load older messages"}
          </button>
        )}
        {!loadError && messages.length === 0 && (
          <p className="text-sm text-admin-muted">{hasOlder === null ? "Loading conversation…" : "No messages yet."}</p>
        )}
        {!unavailable && messages.map((message) => {
          const own = message.sender === username;
          return (
            <article key={message.id} className={`w-fit max-w-[90%] rounded-xl px-3 py-2 sm:max-w-[78%] ${own ? "ml-auto rounded-br-sm bg-blue-100" : "rounded-bl-sm border border-admin-line bg-white"}`}>
              <p className="whitespace-pre-wrap break-words text-sm text-admin-ink">{message.text}</p>
              <p className="mt-1 text-xs text-admin-muted">
                {own ? "You" : peer.name} · <time dateTime={message.sentAt}>{dateFormat.format(new Date(message.sentAt))}</time>
              </p>
            </article>
          );
        })}
      </div>
      <form onSubmit={send} className="space-y-2 border-t border-admin-line p-4">
        {actionError && <p role="alert" className="text-sm text-amber-800">{actionError}</p>}
        <label htmlFor="message-text" className="block text-sm font-medium text-admin-secondary">Message</label>
        <div className="flex items-end gap-2">
          <textarea id="message-text" rows={2} value={text} onChange={(event) => setText(event.target.value)}
            maxLength={2000} readOnly={sending} disabled={unavailable} required
            className="min-w-0 flex-1 rounded-lg border border-admin-line bg-admin-canvas px-3 py-2 text-admin-ink" />
          <button type="submit" className="inline-flex items-center gap-2 rounded-lg bg-admin-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-900 disabled:opacity-50" disabled={!text.trim() || sending || unavailable}>
            <Send className="size-4" aria-hidden /> {sending ? "Sending…" : "Send"}
          </button>
        </div>
      </form>
    </section>
  );
}

export default function MessagesPage() {
  const [directory, setDirectory] = useState<Directory | null>(null);
  const [selected, setSelected] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const peer = directory?.contacts.find((contact) => contact.username === selected);
  const term = query.trim().toLowerCase();
  const contacts = directory?.contacts.filter((contact) =>
    [contact.name, contact.username, contact.subcity, ROLE_LABEL[contact.role]].some((label) => label?.toLowerCase().includes(term)),
  ) ?? [];

  useEffect(() => {
    const controller = new AbortController();
    void adminFetch<Directory>(endpoint, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setDirectory(data); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [attempt]);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold text-admin-ink">Messages</h1>
      {error && (
        <div className="flex items-center gap-3" role="status">
          <p className="text-sm text-amber-800">Contacts could not be loaded.</p>
          <button type="button" className={button} onClick={() => { setError(false); setAttempt((value) => value + 1); }}>Try again</button>
        </div>
      )}
      {!directory && !error && <p role="status" className="text-sm text-admin-muted">Loading contacts…</p>}
      {directory && (
        <div className="grid gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
          <section aria-label="Contacts" className="min-w-0 rounded-xl border border-admin-line bg-white shadow-xs">
            <div className="border-b border-admin-line p-4">
              <h2 className="text-sm font-semibold text-admin-ink">Contacts</h2>
              <label className="relative mt-3 block">
                <span className="sr-only">Search contacts</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-admin-muted" aria-hidden />
                <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search contacts" className="w-full rounded-lg border border-admin-line bg-admin-canvas py-2 pl-9 pr-3 text-sm text-admin-ink" />
              </label>
            </div>
            <div className="max-h-44 overflow-y-auto p-2 lg:max-h-[33rem]">
              {contacts.length ? (
                <ul className="space-y-0.5">
                  {contacts.map((contact) => (
                    <li key={contact.username}>
                      <button type="button" aria-pressed={contact.username === selected} onClick={() => setSelected(contact.username)}
                        className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left ${contact.username === selected ? "bg-blue-50 ring-1 ring-inset ring-blue-200" : "hover:bg-admin-canvas"}`}>
                        <ContactAvatar name={contact.name} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-admin-ink">{contact.name}</span>
                          <span className="block truncate text-xs text-admin-muted">{ROLE_LABEL[contact.role]}{contact.subcity && ` · ${contact.subcity}`}</span>
                        </span>
                        {contact.username === selected && <ChevronRight className="size-4 shrink-0 text-admin-accent" aria-hidden />}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-2 py-3 text-sm text-admin-muted">{directory.contacts.length ? "No matching contacts." : "No contacts available."}</p>
              )}
            </div>
          </section>
          {peer ? <Conversation key={peer.username} peer={peer} username={directory.username} /> : (
            <div className="grid min-h-48 place-items-center rounded-xl border border-admin-line bg-white p-6 text-center shadow-xs lg:min-h-[26rem]">
              <div>
                <span className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-blue-50 text-admin-accent">
                  <MessageSquare className="size-5" aria-hidden />
                </span>
                <h2 className="font-semibold text-admin-ink">{directory.contacts.length ? "Choose a contact" : "No conversations available"}</h2>
                {directory.contacts.length > 0 && <p className="mt-1 text-sm text-admin-muted">Select a colleague to open a private conversation.</p>}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
