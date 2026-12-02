import { useState } from "react";
import { FileCode2, Globe, Play, Sparkles, UploadCloud } from "lucide-react";

interface SourceSelectorProps {
  baselineTarget: string;
  candidateTarget: string;
  baselineLabel: string;
  candidateLabel: string;
  loadingBaselineRpc: boolean;
  loadingCandidateRpc: boolean;
  onBaselineTargetChange: (val: string) => void;
  onCandidateTargetChange: (val: string) => void;
  onFetchBaselineRpc: () => void;
  onFetchCandidateRpc: () => void;
  onUploadBaselineWasm: (file: File) => void;
  onUploadCandidateWasm: (file: File) => void;
  onLoadBreakingDemo: () => void;
  onLoadSafeDemo: () => void;
}

interface SourcePanelProps {
  heading: string;
  label: string;
  labelColor: string;
  targetValue: string;
  loadingRpc: boolean;
  onTargetChange: (val: string) => void;
  onFetchRpc: () => void;
  onUploadWasm: (file: File) => void;
  uploadLabel: string;
}

function SourcePanel({
  heading,
  label,
  labelColor,
  targetValue,
  loadingRpc,
  onTargetChange,
  onFetchRpc,
  onUploadWasm,
  uploadLabel,
}: SourcePanelProps) {
  const [dragging, setDragging] = useState(false);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) onUploadWasm(file);
      }}
      className={`space-y-3 rounded-xl border p-4 transition ${
        dragging
          ? "border-violet-400 bg-violet-500/10"
          : "border-slate-800 bg-slate-950/60"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          {heading}
        </span>
        <span className={`truncate font-mono text-[11px] ${labelColor}`}>
          {label}
        </span>
      </div>

      <div className="flex gap-2">
        <input
          value={targetValue}
          onChange={(e) => onTargetChange(e.target.value)}
          placeholder="C... Contract ID or 64-char WASM hash"
          className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono text-xs text-white focus:border-violet-500 focus:outline-none"
        />
        <button
          type="button"
          disabled={loadingRpc || targetValue.trim().length === 0}
          onClick={onFetchRpc}
          className="inline-flex items-center gap-1.5 rounded-lg bg-violet-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-violet-400 disabled:opacity-50"
        >
          <Globe className="h-3.5 w-3.5" />
          {loadingRpc ? "Fetching..." : "Fetch RPC"}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800">
          <FileCode2 className="h-3.5 w-3.5 text-violet-400" />
          {uploadLabel}
          <input
            type="file"
            accept=".wasm"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadWasm(file);
              e.currentTarget.value = "";
            }}
          />
        </label>
        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
          <UploadCloud className="h-3.5 w-3.5" />
          or drag &amp; drop .wasm
        </span>
      </div>
    </div>
  );
}

export function SourceSelector({
  baselineTarget,
  candidateTarget,
  baselineLabel,
  candidateLabel,
  loadingBaselineRpc,
  loadingCandidateRpc,
  onBaselineTargetChange,
  onCandidateTargetChange,
  onFetchBaselineRpc,
  onFetchCandidateRpc,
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
            Fetch deployed contracts or WASM hashes from Soroban RPC, or upload/drop compiled{" "}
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
        <SourcePanel
          heading="1. Baseline (Live or v1 WASM)"
          label={baselineLabel}
          labelColor="text-violet-300"
          targetValue={baselineTarget}
          loadingRpc={loadingBaselineRpc}
          onTargetChange={onBaselineTargetChange}
          onFetchRpc={onFetchBaselineRpc}
          onUploadWasm={onUploadBaselineWasm}
          uploadLabel="Upload baseline .wasm"
        />

        <SourcePanel
          heading="2. Candidate (New Upgrade WASM)"
          label={candidateLabel}
          labelColor="text-emerald-300"
          targetValue={candidateTarget}
          loadingRpc={loadingCandidateRpc}
          onTargetChange={onCandidateTargetChange}
          onFetchRpc={onFetchCandidateRpc}
          onUploadWasm={onUploadCandidateWasm}
          uploadLabel="Upload candidate .wasm"
        />
      </div>
    </section>
  );
}
