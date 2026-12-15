"use client";

import { useState, type CSSProperties } from "react";
import type { ConnectRequestState } from "@/lib/profile/connect";

export function ConnectRequestControl({
  targetId,
  requestState,
  canRequest,
  pathLabel,
  friends,
}: {
  targetId: string;
  requestState: ConnectRequestState;
  canRequest: boolean;
  pathLabel: string;
  friends?: boolean;
}) {
  const [state, setState] = useState(requestState);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    setError("");
    const res = await fetch("/api/connect/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetId, note: note.trim() || undefined }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(typeof data.error === "string" ? data.error : "Could not send.");
      return;
    }
    setState("requested");
    setOpen(false);
  }

  async function removeFriend() {
    setBusy(true);
    const res = await fetch(`/api/connect/friends/${targetId}`, { method: "DELETE" });
    setBusy(false);
    if (res.ok) setState("none");
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
      {pathLabel ? (
        <p style={{ margin: 0, fontSize: 12, color: "#78716c", lineHeight: 1.4 }}>{pathLabel}</p>
      ) : null}
      {state === "friends" ? (
        <button type="button" disabled={busy} onClick={() => void removeFriend()} style={quietBtn}>
          Remove connection
        </button>
      ) : state === "requested" ? (
        <button type="button" disabled style={quietBtn}>Requested</button>
      ) : state === "blocked" ? null : canRequest && state === "none" ? (
        <button type="button" onClick={() => setOpen(true)} style={primaryBtn}>Request to connect</button>
      ) : state === "too_far" ? (
        <p style={{ margin: 0, fontSize: 12, color: "#a8a29e" }}>Outside your 4-level network</p>
      ) : null}
      {open ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
          style={{ display: "flex", flexDirection: "column", gap: 6 }}
        >
          <input
            value={note}
            maxLength={140}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Optional note"
            aria-label="Note"
            style={{ border: "1px solid #e7e5e4", borderRadius: 8, padding: "8px 10px", fontSize: 13 }}
          />
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" disabled={busy} style={primaryBtn}>{busy ? "Sending…" : "Send"}</button>
            <button type="button" onClick={() => setOpen(false)} style={quietBtn}>Cancel</button>
          </div>
        </form>
      ) : null}
      {error ? <p style={{ margin: 0, fontSize: 12, color: "#b91c1c" }}>{error}</p> : null}
    </div>
  );
}

const primaryBtn: CSSProperties = {
  border: "none",
  borderRadius: 999,
  background: "#6d28d9",
  color: "white",
  fontSize: 12,
  fontWeight: 700,
  padding: "7px 12px",
  cursor: "pointer",
};

const quietBtn: CSSProperties = {
  border: "1px solid #e7e5e4",
  borderRadius: 999,
  background: "white",
  color: "#44403c",
  fontSize: 12,
  fontWeight: 700,
  padding: "7px 12px",
  cursor: "pointer",
};
