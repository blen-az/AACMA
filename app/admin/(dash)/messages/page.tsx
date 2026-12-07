"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import { adminFetch } from "@/components/admin/data";
import { ROLE_LABEL, type AccountProfile } from "@/lib/admin/roles";
import type { Message } from "@/lib/admin/messages";

type Directory = { username: string; contacts: AccountProfile[] };
type History = { messages: Message[]; hasOlder: boolean };

const endpoint = "/api/admin/messages";
const button = "rounded-lg border border-line px-3 py-2 text-sm text-white hover:bg-white/5 disabled:opacity-50";
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function mergeMessages(current: Message[], incoming: Message[]) {
  const byId = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => a.id < b.id ? -1 : a.id === b.id ? 0 : 1);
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
    <section className="min-w-0 rounded-xl border border-line bg-surface" aria-label={`Conversation with ${peer.name}`}>
      <header className="border-b border-line px-4 py-3">
        <h2 className="break-words font-semibold text-white">{peer.name}</h2>
        <p className="text-sm text-slate-400">{ROLE_LABEL[peer.role]}{peer.subcity && ` · ${peer.subcity}`}</p>
      </header>
      {loadError && <p className="px-4 pt-3 text-sm text-amber-200" role="status">{loadError}</p>}
      <div
        ref={log}
        className="h-[min(48dvh,32rem)] min-h-40 space-y-3 overflow-y-auto px-4 py-4"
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
          <p className="text-sm text-slate-400">{hasOlder === null ? "Loading conversation…" : "No messages yet."}</p>
        )}
        {!unavailable && messages.map((message) => {
          const own = message.sender === username;
          return (
            <article key={message.id} className={`w-fit max-w-[90%] rounded-xl px-3 py-2 sm:max-w-[78%] ${own ? "ml-auto bg-brand-blue/20" : "bg-base"}`}>
              <p className="whitespace-pre-wrap break-words text-sm text-white">{message.text}</p>
              <p className="mt-1 text-xs text-slate-400">
                {own ? "You" : peer.name} · <time dateTime={message.sentAt}>{dateFormat.format(new Date(message.sentAt))}</time>
              </p>
            </article>
          );
        })}
      </div>
      <form onSubmit={send} className="space-y-2 border-t border-line p-4">
        {actionError && <p role="alert" className="text-sm text-amber-200">{actionError}</p>}
        <label htmlFor="message-text" className="block text-sm font-medium text-slate-200">Message</label>
        <div className="flex items-end gap-2">
          <textarea id="message-text" rows={2} value={text} onChange={(event) => setText(event.target.value)}
            maxLength={2000} readOnly={sending} disabled={unavailable} required
            className="min-w-0 flex-1 rounded-lg border border-line bg-base px-3 py-2 text-white" />
          <button type="submit" className={`${button} inline-flex items-center gap-2 bg-brand-blue/15`} disabled={!text.trim() || sending || unavailable}>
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
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const peer = directory?.contacts.find((contact) => contact.username === selected);

  useEffect(() => {
    const controller = new AbortController();
    void adminFetch<Directory>(endpoint, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setDirectory(data); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [attempt]);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold text-white">Messages</h1>
      {error && (
        <div className="flex items-center gap-3" role="status">
          <p className="text-sm text-amber-200">Contacts could not be loaded.</p>
          <button type="button" className={button} onClick={() => { setError(false); setAttempt((value) => value + 1); }}>Try again</button>
        </div>
      )}
      {!directory && !error && <p role="status" className="text-sm text-slate-400">Loading contacts…</p>}
      {directory && (
        <div className="grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <div className="rounded-xl border border-line bg-surface p-4 lg:self-start">
            <label htmlFor="message-contact" className="block text-sm font-medium text-slate-200">Contact</label>
            <select id="message-contact" value={selected} onChange={(event) => setSelected(event.target.value)}
              disabled={!directory.contacts.length} className="mt-2 w-full rounded-lg border border-line bg-base px-3 py-2 text-sm text-white">
              <option value="">{directory.contacts.length ? "Choose a contact" : "No contacts available"}</option>
              {directory.contacts.map((contact) => (
                <option key={contact.username} value={contact.username}>{contact.name} (@{contact.username})</option>
              ))}
            </select>
          </div>
          {peer && <Conversation key={peer.username} peer={peer} username={directory.username} />}
        </div>
      )}
    </div>
  );
}
