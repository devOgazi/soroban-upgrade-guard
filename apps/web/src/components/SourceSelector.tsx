import { FileCode2, Globe, Play, Sparkles } from "lucide-react";

interface SourceSelectorProps {
  baselineContractId: string;
  candidateLabel: string;
  baselineLabel: string;
  loadingRpc: boolean;
  onBaselineContractChange: (val: string) => void;
  onFetchBaselineRpc: () => void;
  onUploadBaselineWasm: (file: File) => void;
  onUploadCandidateWasm: (file: File) => void;
  onLoadBreakingDemo: () => void;
  onLoadSafeDemo: () => void;
}

export function SourceSelector({
  baselineContractId,
  candidateLabel,
  baselineLabel,
  loadingRpc,
  onBaselineContractChange,
  onFetchBaselineRpc,
  onUploadBaselineWasm,
  onUploadCandidateWasm,
  onLoadBreakingDemo,
  onLoadSafeDemo,
}: SourceSelectorProps) {
  return (
    <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">
            Compare Baseline vs. Candidate WASM
          </h2>
          <p className="text-xs text-slate-400">
            Fetch a deployed contract from Soroban RPC or upload compiled{" "}
            <code className="text-violet-300">.wasm</code> binaries
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onLoadBreakingDemo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Breaking Storage Demo
          </button>
          <button
            type="button"
            onClick={onLoadSafeDemo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
          >
            <Play className="h-3.5 w-3.5" />
            Safe Upgrade Demo
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Baseline */}
        <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              1. Baseline (Live or v1 WASM)
            </span>
            <span className="truncate font-mono text-[11px] text-violet-300">
              {baselineLabel}
            </span>
          </div>

          <div className="flex gap-2">
            <input
              value={baselineContractId}
              onChange={(e) => onBaselineContractChange(e.target.value)}
              placeholder="C... Soroban Contract ID"
              className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono text-xs text-white focus:border-violet-500 focus:outline-none"
            />
            <button
              type="button"
              disabled={loadingRpc}
              onClick={onFetchBaselineRpc}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-violet-400 disabled:opacity-50"
            >
              <Globe className="h-3.5 w-3.5" />
              {loadingRpc ? "Fetching..." : "Fetch RPC"}
            </button>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800">
            <FileCode2 className="h-3.5 w-3.5 text-violet-400" />
            Or upload baseline .wasm
            <input
              type="file"
              accept=".wasm"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadBaselineWasm(file);
              }}
            />
          </label>
        </div>

        {/* Candidate */}
        <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              2. Candidate (New Upgrade WASM)
            </span>
            <span className="truncate font-mono text-[11px] text-emerald-300">
              {candidateLabel}
            </span>
          </div>

          <p className="text-xs text-slate-400">
            Upload your newly compiled{" "}
            <code className="text-slate-200">target/wasm32v1-none/release/*.wasm</code>{" "}
            file to verify backwards compatibility before calling{" "}
            <code className="text-slate-200">update_current_contract_wasm</code>.
          </p>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-violet-500/40 bg-violet-500/10 px-3.5 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/20">
            <FileCode2 className="h-4 w-4 text-violet-400" />
            Upload Candidate .wasm
            <input
              type="file"
              accept=".wasm"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadCandidateWasm(file);
              }}
            />
          </label>
        </div>
      </div>
    </section>
  );
}
