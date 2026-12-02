import type { DiffFinding, Severity } from "@soroban-upgrade-guard/core";

interface FindingsListProps {
  findings: DiffFinding[];
}

const BADGE: Record<Severity, string> = {
  breaking: "border-rose-500/40 bg-rose-500/15 text-rose-300",
  warning: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  safe: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
};

export function FindingsList({ findings }: FindingsListProps) {
  if (findings.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 text-center text-xs text-slate-400">
        No schema or ABI differences detected between baseline and candidate.
      </div>
    );
  }

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-white">
        Compatibility Findings ({findings.length})
      </h2>
      <div className="grid gap-3">
        {findings.map((f) => (
          <article
            key={f.id}
            className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] text-slate-500">
                {f.id}
              </span>
              <span className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                {f.ruleId}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                  BADGE[f.severity]
                }`}
              >
                {f.severity}
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                {f.category}
              </span>
              <span className="font-mono text-xs text-violet-300">
                {f.symbol}
              </span>
            </div>

            <h3 className="mt-2 text-sm font-semibold text-white">{f.title}</h3>
            <p className="mt-1 text-xs text-slate-300">{f.detail}</p>
            {f.severity !== "safe" && (
              <p className="mt-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-slate-400">
                <span className="font-semibold text-slate-200">
                  Remediation:
                </span>{" "}
                {f.remediation}
              </p>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
