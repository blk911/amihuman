"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { VerifiedHumanBadge } from "@/components/universe/VerifiedHumanBadge";

type Seat = {
  id: string;
  name: string | null;
  photoUrl: string | null;
  letter: "F" | "T" | "W" | null;
  masked: boolean;
  unnamed: boolean;
  dotted: boolean;
  verified: boolean;
};

type Payload = {
  hub: Seat;
  seats: Seat[];
  guarantee: { filled: number; verified: boolean };
  viewerId: string;
};

type Crumb = { id: string; name: string };

const SIZE = 460;

export function UniverseWheel() {
  const [hubId, setHubId] = useState<string | null>(null);
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [crumbs, setCrumbs] = useState<Crumb[]>([]);
  const [rotation, setRotation] = useState(0);
  const [ask, setAsk] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const drag = useRef<{ x: number; rot: number; last: number; v: number } | null>(null);

  const load = useCallback(async (id: string | null) => {
    setError("");
    const res = await fetch(id ? `/api/universe?hub=${id}` : "/api/universe", { credentials: "include" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(typeof body.error === "string" ? body.error : "Could not open this universe.");
      return;
    }
    setData(body);
    setHubId(body.hub.id);
    setCrumbs((current) => {
      if (current.length === 0) return [{ id: body.hub.id, name: body.viewerId === body.hub.id ? "You" : body.hub.name || "Member" }];
      return current;
    });
    setRotation(0);
  }, []);

  useEffect(() => {
    void load(null);
  }, [load]);

  const seats = useMemo(() => data?.seats ?? [], [data]);
  const slots = Math.max(10, seats.length);
  const step = 360 / slots;

  const selectedIndex = useMemo(() => {
    if (seats.length === 0) return -1;
    let best = 0;
    let bestDist = 999;
    seats.forEach((_, index) => {
      const angle = normalize(index * (360 / slots) + rotation);
      const dist = Math.abs(angle > 180 ? angle - 360 : angle);
      if (dist < bestDist) {
        best = index;
        bestDist = dist;
      }
    });
    return best;
  }, [seats, rotation, slots]);

  const selected = selectedIndex >= 0 ? seats[selectedIndex] : null;

  function onPointerDown(event: React.PointerEvent) {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, rot: rotation, last: event.clientX, v: 0 };
  }
  function onPointerMove(event: React.PointerEvent) {
    if (!drag.current) return;
    const dx = event.clientX - drag.current.x;
    drag.current.v = event.clientX - drag.current.last;
    drag.current.last = event.clientX;
    setRotation(drag.current.rot + dx * 0.45);
  }
  function onPointerUp() {
    if (!drag.current || seats.length === 0) {
      drag.current = null;
      return;
    }
    let next = rotation + drag.current.v * 8;
    const slot = 360 / slots;
    const nearest = Math.round(next / slot) * slot;
    setRotation(nearest);
    drag.current = null;
  }

  async function fly(seat: Seat) {
    if (!seat.name || seat.unnamed || seat.masked) return;
    const res = await fetch("/api/universe/hop", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hubId: seat.id }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(typeof body.message === "string" ? body.message : "That's enough exploring for today.");
      return;
    }
    if (body.delayMs) await new Promise((resolve) => setTimeout(resolve, body.delayMs));
    setCrumbs((current) => [...current, { id: seat.id, name: seat.name || "Member" }]);
    await load(seat.id);
  }

  async function reachYes() {
    if (!selected || !data || !hubId) return;
    if (hubId === data.viewerId) {
      setBusy("Open their universe from someone you both know, then choose Yes.");
      setAsk(false);
      return;
    }
    setBusy("Reaching…");
    const res = await fetch("/api/universe/reach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bridgeId: hubId, recipientId: selected.id }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(res.ok ? "Reach invite sent." : (body.error || "Could not send."));
    setAsk(false);
  }

  async function connectNo() {
    if (!selected) return;
    setBusy("Sending…");
    const res = await fetch("/api/connect/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetId: selected.id, note: note.trim() || undefined }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(res.ok ? "Requested." : (body.error || "Could not send."));
    setAsk(false);
  }

  const gold = data?.guarantee.filled ?? 0;

  return (
    <div className="overflow-hidden rounded-[28px] border border-white/10 bg-[#070b14] text-white" style={{ minHeight: 560 }}>
      <div className="flex items-center justify-between gap-3 px-4 pt-4">
        <div className="flex min-w-0 flex-wrap items-center gap-1 text-[12px] text-cyan-100/80">
          {crumbs.map((crumb, index) => (
            <button
              key={`${crumb.id}-${index}`}
              type="button"
              className="border-0 bg-transparent p-0 text-cyan-100/80"
              onClick={() => {
                setCrumbs(crumbs.slice(0, index + 1));
                void load(crumb.id);
              }}
            >
              {index > 0 ? " > " : ""}{crumb.name}
            </button>
          ))}
        </div>
        {data?.hub.verified ? <VerifiedHumanBadge /> : null}
      </div>
      {error ? <p className="px-4 text-xs text-amber-200">{error}</p> : null}
      <div
        className="relative mx-auto mt-2"
        style={{ width: SIZE, maxWidth: "100%", height: SIZE, touchAction: "none" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={(event) => {
          event.preventDefault();
          setRotation((value) => value + event.deltaY * 0.15);
        }}
      >
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full w-full">
          <defs>
            <radialGradient id="space" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#12324a" />
              <stop offset="100%" stopColor="#070b14" />
            </radialGradient>
          </defs>
          <circle cx={SIZE / 2} cy={SIZE / 2} r="210" fill="url(#space)" />
          <circle cx={SIZE / 2} cy={SIZE / 2} r="168" fill="none" stroke="rgba(125,211,252,0.35)" strokeWidth="1" />
          {Array.from({ length: 10 }).map((_, index) => {
            const start = -Math.PI / 2 + (index / 10) * Math.PI * 1.35;
            const end = start + (Math.PI * 1.35) / 10 - 0.03;
            const on = index < gold;
            return (
              <path
                key={index}
                d={arc(SIZE / 2, SIZE / 2, 188, start, end)}
                stroke={on ? "#f5d78e" : "rgba(245,215,142,0.18)"}
                strokeWidth="6"
                fill="none"
                strokeLinecap="round"
              />
            );
          })}
        </svg>
        <Hub photo={data?.hub.photoUrl} name={data?.hub.name} verified={data?.hub.verified} />
        {Array.from({ length: slots }).map((_, index) => {
          const seat = seats[index] ?? null;
          const angle = ((index * step + rotation) * Math.PI) / 180 - Math.PI / 2;
          const x = SIZE / 2 + Math.cos(angle) * 168;
          const y = SIZE / 2 + Math.sin(angle) * 168;
          const closeness = Math.cos(angle + Math.PI / 2);
          const scale = seat ? 0.72 + Math.max(0, closeness) * 0.55 : 0.7;
          return (
            <button
              key={seat?.id ?? `empty-${index}`}
              type="button"
              className="absolute border-0 bg-transparent p-0"
              style={{ left: x, top: y, transform: `translate(-50%, -50%) scale(${scale})`, opacity: seat ? 0.55 + Math.max(0, closeness) * 0.45 : 0.35 }}
              onClick={() => {
                if (seat && index === selectedIndex) void fly(seat);
              }}
            >
              <Face seat={seat} dotted={Boolean(seat?.dotted)} />
            </button>
          );
        })}
        <div className="pointer-events-none absolute left-1/2 top-3 w-40 -translate-x-1/2 rounded-2xl border border-[#f5d78e] bg-black/40 p-2 text-center shadow-[0_0_24px_rgba(245,215,142,0.35)]">
          {selected ? (
            <>
              <Face seat={selected} large />
              <p className="mb-0 mt-1 truncate text-[12px] font-semibold">{selected.name || (selected.masked ? selected.letter : "·")}</p>
            </>
          ) : (
            <p className="m-0 text-[11px] text-white/50">Empty seat</p>
          )}
        </div>
      </div>
      <div className="flex flex-col items-center gap-2 px-4 pb-5">
        {selected && !selected.unnamed && !selected.masked ? (
          <button type="button" onClick={() => { setAsk(true); setBusy(""); }} className="rounded-full bg-[#f5d78e] px-4 py-2 text-xs font-bold text-stone-900">
            Connect
          </button>
        ) : (
          <p className="m-0 text-[11px] text-white/40">Spin to someone you can see</p>
        )}
        {busy ? <p className="m-0 text-xs text-cyan-100">{busy}</p> : null}
        {ask && selected ? (
          <div className="w-full max-w-sm rounded-2xl bg-white p-3 text-stone-900">
            <p className="m-0 text-sm font-bold">Do you know them?</p>
            <div className="mt-2 flex gap-2">
              <button type="button" className="rounded-full bg-stone-900 px-3 py-1.5 text-xs font-bold text-white" onClick={() => void reachYes()}>Yes</button>
              <button type="button" className="rounded-full border border-stone-200 px-3 py-1.5 text-xs font-bold" onClick={() => void connectNo()}>No</button>
              <button type="button" className="ml-auto text-xs text-stone-500" onClick={() => setAsk(false)}>Close</button>
            </div>
            <input
              value={note}
              maxLength={140}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Optional note if you don't"
              className="mt-2 w-full rounded-lg border border-stone-200 px-2 py-1.5 text-xs"
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Hub({ photo, name, verified }: { photo?: string | null; name?: string | null; verified?: boolean }) {
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center">
      <div className="relative h-20 w-20 overflow-hidden rounded-full border-2 border-cyan-200/70 bg-stone-800 shadow-[0_0_30px_rgba(125,211,252,0.45)]">
        {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : null}
        {verified ? <span className="absolute -right-1 -top-1"><VerifiedHumanBadge /></span> : null}
      </div>
      <p className="mb-0 mt-1 max-w-[120px] truncate text-center text-[11px] text-cyan-50">{name}</p>
    </div>
  );
}

function Face({ seat, large, dotted }: { seat: Seat | null; large?: boolean; dotted?: boolean }) {
  const size = large ? "h-16 w-16" : "h-11 w-11";
  if (!seat) return <span className={`block rounded-full border border-white/15 bg-white/5 ${size}`} />;
  if (seat.masked) {
    return <span className={`grid place-items-center rounded-full border border-white/30 bg-white/10 text-sm font-bold ${size}`}>{seat.letter}</span>;
  }
  if (seat.unnamed || !seat.photoUrl && !seat.name) {
    return <span className={`block rounded-full bg-cyan-100/70 ${large ? "h-3 w-3" : "h-2.5 w-2.5"}`} />;
  }
  return (
    <span className={`relative block overflow-hidden rounded-full border ${dotted ? "border-dashed border-violet-300" : "border-white/40"} bg-stone-700 ${size}`}>
      {seat.photoUrl ? <img src={seat.photoUrl} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-[10px]">{seat.letter}</span>}
      {seat.verified ? <span className="absolute bottom-0 right-0"><VerifiedHumanBadge /></span> : null}
    </span>
  );
}

function normalize(deg: number) {
  const value = ((deg % 360) + 360) % 360;
  return value;
}

function arc(cx: number, cy: number, r: number, start: number, end: number) {
  const p = (angle: number) => [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
  const [x1, y1] = p(start);
  const [x2, y2] = p(end);
  const large = end - start > Math.PI ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`;
}
