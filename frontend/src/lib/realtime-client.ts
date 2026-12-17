"use client";

import { useEffect, useRef, useState } from "react";

export type RealtimeConnectionState = "connecting" | "live" | "offline";

export interface RealtimeAlertMessage {
  type: "security_event";
  channel: "network" | "web" | "alerts" | "health" | string;
  id: string;
  rule_id: string;
  rule_description: string;
  source_type: string | null;
  source_ip: string | null;
  destination_ip: string | null;
  protocol: string | null;
  http_method: string | null;
  http_status_code: number | null;
  request_path: string | null;
  event_type: string | null;
  alert_category: string | null;
  decoder_name: string | null;
  agent_name: string | null;
  status: string | null;
  severity_level: number;
  timestamp: string | null;
}

export interface RealtimeLatencyMessage {
  type: "latency_measurement";
  channel: "health";
  target_key: string;
  target: string;
  probe_type: string;
  available: boolean;
  response_ms: number | null;
  avg_ms: number | null;
  packet_loss_pct: number | null;
  http_status_code: number | null;
  ttfb_ms: number | null;
  status: string;
  error: string | null;
  measured_at: string;
}

export type RealtimeMessage = RealtimeAlertMessage | RealtimeLatencyMessage | Record<string, unknown>;

type Listener = (message: RealtimeMessage) => void;

const listeners = new Set<Listener>();
let socket: WebSocket | null = null;
let retryTimer: number | null = null;
let backoff = 1000;
let started = false;

function notifyStateListeners(state: RealtimeConnectionState) {
  for (const listener of listeners) {
    listener({ type: "connection_state", state } as RealtimeMessage);
  }
}

function connect() {
  if (typeof window === "undefined") return;
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  socket = new WebSocket(`${protocol}//${window.location.host}/ws/security-events`);
  socket.onopen = () => {
    backoff = 1000;
    notifyStateListeners("live");
  };
  socket.onmessage = (event) => {
    try {
      const parsed = JSON.parse(String(event.data)) as RealtimeMessage;
      for (const listener of listeners) listener(parsed);
    } catch {
      // Ignore malformed frames; the socket remains usable.
    }
  };
  socket.onerror = () => {
    try {
      socket?.close();
    } catch {
      // Already closing.
    }
  };
  socket.onclose = () => {
    socket = null;
    if (listeners.size === 0) return;
    notifyStateListeners("offline");
    retryTimer = window.setTimeout(() => {
      backoff = Math.min(backoff * 2, 30000);
      connect();
    }, backoff);
  };
}

function ensureStarted() {
  if (started) return;
  started = true;
  notifyStateListeners("connecting");
  connect();
}

function stopIfIdle() {
  if (listeners.size > 0) return;
  started = false;
  if (retryTimer !== null) {
    window.clearTimeout(retryTimer);
    retryTimer = null;
  }
  try {
    socket?.close();
  } catch {
    // Already closed.
  }
  socket = null;
}

/** Subscribe to the dashboard's single security-event WebSocket. */
export function useRealtimeEvents(onMessage: (message: RealtimeMessage) => void) {
  const [state, setState] = useState<RealtimeConnectionState>("connecting");
  const handlerRef = useRef(onMessage);

  useEffect(() => {
    handlerRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    let cancelled = false;
    const listener: Listener = (message) => {
      if (message.type === "connection_state") {
        const next = (message as { state?: RealtimeConnectionState }).state;
        if (next && !cancelled) setState(next);
        return;
      }
      handlerRef.current(message);
    };
    listeners.add(listener);
    ensureStarted();
    return () => {
      cancelled = true;
      listeners.delete(listener);
      stopIfIdle();
    };
  }, []);

  return state;
}
