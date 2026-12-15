"use client";

import { useCallback, useEffect, useState } from "react";

type Incoming = {
  id: string;
  kind?: "connect" | "reach";
  note: string | null;
  pathLabel: string;
  requester: { id: string; firstName: string; lastName: string; photoUrl: string | null };
};

type Notice = { id: string; body: string };

export function RequestsInbox({ onCount }: { onCount?: (count: number) => void }) {
  const [items, setItems] = useState<Incoming[]>([]);
  const [reach, setReach] = useState<Incoming[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/connect/requests", { credentials: "include" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(typeof data.error === "string" ? data.error : "Could not load requests.");
    else {
      setItems(data.requests ?? []);
      setReach(data.reach ?? []);
      setNotices(data.notices ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!loading) onCount?.(items.length + reach.length);
  }, [loading, items.length, reach.length, onCount]);

  async function act(id: string, action: "accept" | "ignore" | "block") {
    const res = await fetch(`/api/connect/requests/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) setItems((current) => current.filter((item) => item.id !== id));
  }

  async function decideReach(id: string, action: "accept" | "decline") {
    const res = await fetch(`/api/universe/reach/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) setReach((current) => current.filter((item) => item.id !== id));
  }

  if (loading) return <p className="m-0 px-3 py-6 text-sm text-stone-400">Loading…</p>;
  if (error) return <p className="m-0 px-3 py-6 text-sm text-red-700">{error}</p>;
  if (items.length === 0 && reach.length === 0 && notices.length === 0) {
    return <p className="m-0 px-3 py-6 text-sm text-stone-400">No requests.</p>;
  }

  return (
    <div className="flex flex-col gap-2 p-2">
      {notices.map((notice) => (
        <p key={notice.id} className="m-0 rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-500">{notice.body}</p>
      ))}
      {reach.map((item) => {
        const initials = `${item.requester.firstName[0] ?? ""}${item.requester.lastName[0] ?? ""}`.toUpperCase();
        return (
          <article key={item.id} className="rounded-xl border border-violet-200 bg-white p-3">
            <div className="flex items-center gap-3">
              <Face photo={item.requester.photoUrl} initials={initials} />
              <div>
                <p className="m-0 text-sm font-bold text-stone-900">{item.requester.firstName} {item.requester.lastName}</p>
                <p className="m-0 text-xs text-violet-700">{item.note}</p>
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => void decideReach(item.id, "accept")} className="rounded-full bg-violet-700 px-3 py-1.5 text-xs font-bold text-white">Accept</button>
              <button type="button" onClick={() => void decideReach(item.id, "decline")} className="rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-bold text-stone-600">Decline</button>
            </div>
          </article>
        );
      })}
      {items.map((item) => {
        const initials = `${item.requester.firstName[0] ?? ""}${item.requester.lastName[0] ?? ""}`.toUpperCase();
        return (
          <article key={item.id} className="rounded-xl border border-stone-200 bg-white p-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-stone-200">
                {item.requester.photoUrl ? (
                  <img src={item.requester.photoUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="text-sm font-bold text-stone-500">{initials}</span>
                )}
              </div>
              <div className="min-w-0">
                <p className="m-0 text-sm font-bold text-stone-900">
                  {item.requester.firstName} {item.requester.lastName}
                </p>
                {item.pathLabel ? <p className="m-0 text-xs text-stone-500">{item.pathLabel}</p> : null}
              </div>
            </div>
            {item.note ? <p className="mb-0 mt-2 text-sm text-stone-700">{item.note}</p> : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => void act(item.id, "accept")} className="rounded-full bg-violet-700 px-3 py-1.5 text-xs font-bold text-white">Accept connection</button>
              <button type="button" onClick={() => void act(item.id, "ignore")} className="rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-bold text-stone-600">Ignore</button>
              <button type="button" onClick={() => void act(item.id, "block")} className="rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-bold text-stone-400">Block</button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function Face({ photo, initials }: { photo: string | null; initials: string }) {
  return (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-stone-200">
      {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : <span className="text-sm font-bold text-stone-500">{initials}</span>}
    </div>
  );
}
