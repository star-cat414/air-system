"use client";

import { Download, Printer } from "lucide-react";

import type { DashboardOverview } from "@/types";

function csvEscape(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function ReportExportActions({ overview }: { overview: DashboardOverview }) {
  function downloadCsv() {
    const rows: Array<Array<string | number>> = [
      ["section", "metric", "value"],
      ["summary", "range_hours", overview.range_hours],
      ["summary", "generated_at", overview.generated_at],
      ["summary", "alerts_total", overview.alerts_total],
      ["summary", "alerts_previous_total", overview.alerts_previous_total],
      ["summary", "incidents_total", overview.incidents_total],
      ["summary", "incidents_active", overview.incidents_active],
      ["summary", "blocked_ips_active", overview.blocked_ips_active],
      ["summary", "responses_succeeded", overview.responses_succeeded],
      ["summary", "responses_failed", overview.responses_failed],
      ["summary", "responses_simulated", overview.responses_simulated],
      ["summary", "pending_approvals", overview.pending_approvals],
      ...Object.entries(overview.severity_counts).map(
        ([level, count]) => ["severity", level, count] as Array<string | number>,
      ),
      ...Object.entries(overview.incident_status_counts).map(
        ([status, count]) => ["incident_status", status, count] as Array<string | number>,
      ),
      ...overview.categories.map(
        (entry) => ["category", entry.category, entry.count] as Array<string | number>,
      ),
      ...overview.timeseries.map((bucket) => [
        "timeseries",
        bucket.bucket,
        bucket.total,
        bucket.critical,
        bucket.high,
        bucket.medium,
        bucket.low,
      ] as Array<string | number>),
    ];
    const csv = rows.map((row) => row.map(csvEscape).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `air-soc-report-${overview.range_hours}h.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <span className="flex gap-2">
      <button
        type="button"
        onClick={downloadCsv}
        className="inline-flex items-center gap-2 rounded-lg border border-soc-accent/25 bg-soc-accent/[0.08] px-3.5 py-2 text-xs font-medium text-soc-accent transition hover:bg-soc-accent/15"
      >
        <Download className="size-3.5" aria-hidden="true" />
        Export CSV
      </button>
      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex items-center gap-2 rounded-lg border border-soc-line px-3.5 py-2 text-xs text-soc-muted transition hover:text-soc-text"
      >
        <Printer className="size-3.5" aria-hidden="true" />
        Print / PDF
      </button>
    </span>
  );
}
