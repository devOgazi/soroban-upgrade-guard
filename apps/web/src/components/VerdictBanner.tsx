import { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  OctagonAlert,
} from "lucide-react";
import {
  formatMarkdownReport,
  formatSarifReport,
  type UpgradeDiffReport,
} from "@soroban-upgrade-guard/core";

interface VerdictBannerProps {
  report: UpgradeDiffReport;
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function VerdictBanner({ report }: VerdictBannerProps) {
  const [copied, setCopied] = useState(false);

  const styles = {
    BLOCK: {
      wrap: "border-rose-500/40 bg-rose-500/10",
      badge: "bg-rose-500 text-slate-950",
      icon: OctagonAlert,
      iconColor: "text-rose-400",
      subtitle:
        "Breaking storage or ABI changes detected — upgrading will risk bricking live contract state.",
    },
    WARN: {
      wrap: "border-amber-500/40 bg-amber-500/10",
      badge: "bg-amber-500 text-slate-950",
      icon: AlertTriangle,
      iconColor: "text-amber-400",
      subtitle:
        "Non-breaking warnings detected — review storage migration requirements before upgrading.",
    },
    SAFE: {
      wrap: "border-emerald-500/40 bg-emerald-500/10",
      badge: "bg-emerald-500 text-slate-950",
      icon: CheckCircle2,
      iconColor: "text-emerald-400",
      subtitle:
        "All storage structs, DataKeys, enums, and exported ABIs are backwards-compatible.",
    },
  }[report.verdict];

  const Icon = styles.icon;

  const handleCopyMarkdown = async () => {
    const md = formatMarkdownReport(report);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      downloadFile("soroban-upgrade-report.md", md, "text/markdown;charset=utf-8");
    }
  };

  const handleDownloadJson = () => {
    downloadFile(
      "soroban-upgrade-report.json",
      JSON.stringify(report, null, 2),
      "application/json;charset=utf-8"
    );
  };

  const handleDownloadSarif = () => {
    downloadFile(
      "soroban-upgrade-report.sarif",
      JSON.stringify(formatSarifReport(report), null, 2),
      "application/sarif+json;charset=utf-8"
    );
  };

  return (
    <section
      className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5 ${styles.wrap}`}
    >
      <div className="flex items-start gap-3.5">
        <Icon className={`mt-0.5 h-6 w-6 shrink-0 ${styles.iconColor}`} />
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`rounded-md px-2.5 py-0.5 text-xs font-extrabold tracking-wide ${styles.badge}`}
            >
              VERDICT: {report.verdict}
            </span>
            <span className="text-xs font-medium text-slate-200">
              {report.summary.breakingCount} breaking ·{" "}
              {report.summary.warningCount} warning ·{" "}
              {report.summary.safeCount} safe
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-300">{styles.subtitle}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleDownloadJson}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-900"
        >
          <Download className="h-3.5 w-3.5 text-cyan-400" />
          JSON
        </button>
        <button
          type="button"
          onClick={handleDownloadSarif}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-900"
        >
          <Download className="h-3.5 w-3.5 text-amber-400" />
          SARIF
        </button>
        <button
          type="button"
          onClick={handleCopyMarkdown}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950/90 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-900"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <Copy className="h-3.5 w-3.5 text-violet-400" />
          )}
          {copied ? "Copied PR Comment" : "Copy Markdown Report"}
        </button>
      </div>
    </section>
  );
}
