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
  tieLabel: string | null;
};

type Payload = {
  hub: Seat;
  seats: Seat[];
  guarantee: { filled: number; verified: boolean };
  viewerId: string;
  strand: { label: string } | null;
};

type Crumb = { id: string; name: string };

const SIZE = 520;
const RADIUS = 168;

export function UniverseWheel() {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [crumbs, setCrumbs] = useState<Crumb[]>([]);
  const [rotation, setRotation] = useState(0);
  const [ask, setAsk] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const drag = useRef<{ x: number; rot: number; last: number; v: number } | null>(null);

  const load = useCallback(async (id: string | null, fromId?: string | null) => {
    setError("");
    setAsk(false);
    const params = new URLSearchParams();
    if (id) params.set("hub", id);
    if (fromId) params.set("from", fromId);
    const qs = params.toString();
    const res = await fetch(qs ? `/api/universe?${qs}` : "/api/universe", { credentials: "include" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(typeof body.error === "string" ? body.error : "Could not open this universe.");
      return;
    }
    setData(body);
    setCrumbs((current) => {
      if (current.length === 0) {
        return [{ id: body.hub.id, name: body.viewerId === body.hub.id ? "You" : body.hub.name || "Member" }];
      }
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
      const dist = distToTop(index * step + rotation);
      if (dist < bestDist) {
        best = index;
        bestDist = dist;
      }
    });
    return best;
  }, [seats, rotation, step]);

  const selected = selectedIndex >= 0 ? seats[selectedIndex] : null;

  function onPointerDown(event: React.PointerEvent) {
    if ((event.target as HTMLElement).closest("[data-gold]")) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, rot: rotation, last: event.clientX, v: 0 };
  }
  function onPointerMove(event: React.PointerEvent) {
    if (!drag.current) return;
    const dx = event.clientX - drag.current.x;
    drag.current.v = event.clientX - drag.current.last;
    drag.current.last = event.clientX;
    setRotation(drag.current.rot + dx * 0.4);
  }
  function onPointerUp() {
    if (!drag.current || seats.length === 0) {
      drag.current = null;
      return;
    }
    const flicked = rotation + drag.current.v * 6;
    let best = 0;
    let bestDist = 999;
    seats.forEach((_, index) => {
      const dist = distToTop(index * step + flicked);
      if (dist < bestDist) {
        best = index;
        bestDist = dist;
      }
    });
    setRotation(-best * step);
    drag.current = null;
  }

  async function fly(seat: Seat) {
    if (!data?.hub) return;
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
    const label = seat.name || seat.letter || "Member";
    setCrumbs((current) => [...current, { id: seat.id, name: label }]);
    await load(seat.id, data.hub.id);
  }

  async function reachYes() {
    if (!selected || !data) return;
    setBusy("Reaching…");
    const res = await fetch("/api/universe/reach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bridgeId: data.hub.id, recipientId: selected.id }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(res.ok ? "Reach invite sent." : body.error || "Could not send.");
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
    setBusy(res.ok ? "Requested." : body.error || "Could not send.");
    setAsk(false);
  }

  const gold = data?.guarantee.filled ?? 0;

  return (
    <div className="rounded-[28px] border border-white/10 bg-[#070b14] pb-4 text-white">
      <div className="flex items-center justify-between gap-3 px-4 pt-4">
        <div className="flex min-w-0 flex-wrap items-center gap-1 text-[12px] text-cyan-100/80">
          {crumbs.map((crumb, index) => (
            <button
              key={`${crumb.id}-${index}`}
              type="button"
              className="border-0 bg-transparent p-0 text-cyan-100/80"
              onClick={() => {
                const prior = index > 0 ? crumbs[index - 1].id : null;
                setCrumbs(crumbs.slice(0, index + 1));
                void load(crumb.id, prior);
              }}
            >
              {index > 0 ? " > " : ""}
              {crumb.name}
            </button>
          ))}
        </div>
        {data?.hub.verified ? <VerifiedHumanBadge /> : null}
      </div>
      {error ? <p className="px-4 text-xs text-amber-200">{error}</p> : null}
      {busy ? <p className="px-4 text-xs text-cyan-100">{busy}</p> : null}
      <div
        className="relative mx-auto mt-2"
        style={{ width: SIZE, maxWidth: "100%", height: SIZE, touchAction: "none" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={(event) => {
          event.preventDefault();
          setRotation((value) => value + event.deltaY * 0.12);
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
          <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" stroke="rgba(125,211,252,0.35)" strokeWidth="1" />
          {data?.strand ? (
            <line
              x1={SIZE / 2}
              y1={SIZE / 2}
              x2={SIZE / 2 - 70}
              y2={86}
              stroke="#f5d78e"
              strokeWidth="1.5"
            />
          ) : null}
          {Array.from({ length: 10 }).map((_, index) => {
            const start = -Math.PI / 2 + (index / 10) * Math.PI * 1.35;
            const end = start + Math.PI * 1.35 / 10 - 0.03;
            const on = index < gold;
            return (
              <path
                key={index}
                d={arc(SIZE / 2, SIZE / 2, RADIUS + 20, start, end)}
                stroke={on ? "#f5d78e" : "rgba(245,215,142,0.18)"}
                strokeWidth="6"
                fill="none"
                strokeLinecap="round"
              />
            );
          })}
        </svg>
        {data?.strand ? (
          <p className="absolute left-6 top-16 m-0 max-w-[140px] text-[11px] font-semibold text-[#f5d78e]">
            {data.strand.label}
          </p>
        ) : null}
        <Hub photo={data?.hub.photoUrl} name={data?.hub.name} verified={data?.hub.verified} />
        {Array.from({ length: slots }).map((_, index) => {
          const seat = seats[index] ?? null;
          if (seat && index === selectedIndex) return null;
          const angle = ((index * step + rotation) * Math.PI) / 180 - Math.PI / 2;
          const x = SIZE / 2 + Math.cos(angle) * RADIUS;
          const y = SIZE / 2 + Math.sin(angle) * RADIUS;
          const closeness = Math.cos(angle + Math.PI / 2);
          const scale = seat ? 0.78 + Math.max(0, closeness) * 0.35 : 0.72;
          return (
            <button
              key={seat?.id ?? `empty-${index}`}
              type="button"
              className="absolute border-0 bg-transparent p-0"
              style={{
                left: x,
                top: y,
                transform: "translate(-50%, -50%)",
                opacity: seat ? 0.62 + Math.max(0, closeness) * 0.38 : 0.35,
              }}
              onClick={() => {
                if (seat) void fly(seat);
              }}
            >
              <span className="flex flex-col items-center" style={{ transform: `scale(${scale})` }}>
                <Face seat={seat} dotted={Boolean(seat?.dotted)} />
                {seat && !seat.masked && !seat.unnamed && seat.name ? (
                  <span className="mt-1 max-w-[84px] truncate text-center text-[10px] font-semibold text-cyan-50">
                    {seat.name}
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}
        {selected ? (
          <div
            data-gold
            className="absolute z-10 w-36 -translate-x-1/2 -translate-y-1/2 rounded-2xl border-2 border-[#f5d78e] bg-[#120f08]/90 p-2 text-center shadow-[0_0_24px_rgba(245,215,142,0.45)]"
            style={{ left: "50%", top: SIZE / 2 - RADIUS }}
          >
            <button type="button" className="border-0 bg-transparent p-0" onClick={() => void fly(selected)}>
              <Face seat={selected} large />
              <p className="mb-0 mt-1 truncate text-[12px] font-semibold text-white">
                {selected.masked ? selected.letter : selected.name}
              </p>
            </button>
            {selected.tieLabel ? (
              <p className="mb-0 mt-1 text-[10px] font-semibold text-[#f5d78e]">{selected.tieLabel}</p>
            ) : !selected.masked ? (
              <button
                type="button"
                onClick={() => {
                  setAsk(true);
                  setBusy("");
                }}
                className="mt-1 rounded-full bg-[#f5d78e] px-3 py-1 text-[11px] font-bold text-stone-900"
              >
                Connect
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      {ask && selected && !selected.tieLabel ? (
        <div className="mx-auto mt-2 w-full max-w-sm rounded-2xl bg-white p-3 text-stone-900">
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
  );
}

function Hub({ photo, name, verified }: { photo?: string | null; name?: string | null; verified?: boolean }) {
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2 z-[1] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center">
      <div className="relative h-[72px] w-[72px] overflow-hidden rounded-full border-2 border-cyan-200/70 bg-stone-800 shadow-[0_0_30px_rgba(125,211,252,0.45)]">
        {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : null}
        {verified ? (
          <span className="absolute -right-1 -top-1">
            <VerifiedHumanBadge />
          </span>
        ) : null}
      </div>
      <p className="mb-0 mt-1 max-w-[120px] truncate text-center text-[11px] text-cyan-50">{name}</p>
    </div>
  );
}

function Face({ seat, large, dotted }: { seat: Seat | null; large?: boolean; dotted?: boolean }) {
  const size = large ? "mx-auto block h-[72px] w-[72px]" : "block h-11 w-11";
  if (!seat) return <span className={`rounded-full border border-white/15 bg-white/5 ${size}`} />;
  if (seat.masked) {
    return (
      <span className={`grid place-items-center rounded-full border border-white/30 bg-white/10 text-sm font-bold ${size}`}>
        {seat.letter}
      </span>
    );
  }
  if (seat.unnamed) {
    return <span className={`rounded-full bg-cyan-100/80 ${large ? "mx-auto block h-4 w-4" : "block h-2.5 w-2.5"}`} />;
  }
  return (
    <span className={`relative overflow-hidden rounded-full border ${dotted ? "border-dashed border-violet-300" : "border-white/50"} bg-stone-700 ${size}`}>
      {seat.photoUrl ? (
        <img src={seat.photoUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        <span className="grid h-full place-items-center text-[10px]">{seat.letter}</span>
      )}
    </span>
  );
}

function distToTop(deg: number) {
  const value = ((deg % 360) + 360) % 360;
  return Math.min(value, 360 - value);
}

function arc(cx: number, cy: number, r: number, start: number, end: number) {
  const p = (angle: number) => [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
  const [x1, y1] = p(start);
  const [x2, y2] = p(end);
  const large = end - start > Math.PI ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`;
}
