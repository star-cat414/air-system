"use client";

import { useMemo, useState, useSyncExternalStore } from "react";

const STORAGE_KEY = "air-notification-prefs";

interface Preferences {
  pendingApprovals: boolean;
  criticalAlerts: boolean;
  firewallFailures: boolean;
  weeklyReport: boolean;
}

const DEFAULTS: Preferences = {
  pendingApprovals: true,
  criticalAlerts: true,
  firewallFailures: true,
  weeklyReport: false,
};

const OPTIONS: Array<{ key: keyof Preferences; label: string; hint: string }> = [
  { key: "pendingApprovals", label: "Pending response approvals", hint: "In-app notification badge when decisions await review" },
  { key: "criticalAlerts", label: "Critical alerts", hint: "Hide/show critical entries in the notification panel" },
  { key: "firewallFailures", label: "Firewall failures", hint: "Surface failed block/unblock attempts" },
  { key: "weeklyReport", label: "Weekly report reminder", hint: "Reminder only — reports are generated on demand" },
];

function subscribe(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getSnapshot(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function getServerSnapshot(): string {
  return "";
}

function parsePreferences(raw: string): Preferences {
  if (!raw) return DEFAULTS;
  try {
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Preferences>) };
  } catch {
    return DEFAULTS;
  }
}

export function NotificationPreferences() {
  const raw = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const prefs = useMemo(() => parsePreferences(raw), [raw]);
  const [saved, setSaved] = useState(false);

  function toggle(key: keyof Preferences) {
    const next = { ...prefs, [key]: !prefs[key] };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage unavailable (private mode): preference applies this session only.
    }
    window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY }));
    setSaved(true);
  }

  return (
    <div className="grid gap-3">
      {OPTIONS.map((option) => (
        <label key={option.key} className="flex items-start gap-3 rounded-lg border border-soc-line/80 bg-black/15 px-3 py-2.5">
          <input
            type="checkbox"
            checked={prefs[option.key]}
            onChange={() => toggle(option.key)}
            className="mt-0.5 accent-soc-accent"
          />
          <span>
            <span className="block text-xs font-medium text-soc-text">{option.label}</span>
            <span className="block text-[10px] text-soc-faint">{option.hint}</span>
          </span>
        </label>
      ))}
      <p className="text-[10px] leading-4 text-soc-faint">
        Preferences are stored only in this browser (localStorage) and affect in-app display only.
        {saved ? " Saved." : ""}
      </p>
    </div>
  );
}
