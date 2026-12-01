import { useMemo, useState } from "react";
import { AlertCircle } from "lucide-react";
import {
  diffContractSpecs,
  fetchContractWasmFromRpc,
  parseWasmContractSpec,
  type NetworkPreset,
  type NormalizedContractSpec,
} from "@soroban-upgrade-guard/core";
import { Header } from "./components/Header";
import { SourceSelector } from "./components/SourceSelector";
import { VerdictBanner } from "./components/VerdictBanner";
import { FindingsList } from "./components/FindingsList";
import { SchemaExplorer } from "./components/SchemaExplorer";
import {
  DEMO_BASELINE_SPEC,
  DEMO_BREAKING_CANDIDATE,
  DEMO_SAFE_CANDIDATE,
} from "./lib/demo-specs";

const DEFAULT_TESTNET_CONTRACT =
  "CCBW65LH6QB6N5ORT2WSMQZ2XUU7ZFGUJTPRYIJLB77UBZCKABRMUCPI";

export default function App() {
  const [network, setNetwork] = useState<NetworkPreset>("testnet");
  const [baselineContractId, setBaselineContractId] = useState(
    DEFAULT_TESTNET_CONTRACT
  );
  const [fromSpec, setFromSpec] =
    useState<NormalizedContractSpec>(DEMO_BASELINE_SPEC);
  const [toSpec, setToSpec] = useState<NormalizedContractSpec>(
    DEMO_BREAKING_CANDIDATE
  );
  const [loadingRpc, setLoadingRpc] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const report = useMemo(
    () => diffContractSpecs(fromSpec, toSpec),
    [fromSpec, toSpec]
  );

  const handleFetchBaselineRpc = async () => {
    setLoadingRpc(true);
    setError(null);
    try {
      const remote = await fetchContractWasmFromRpc(
        baselineContractId.trim(),
        network
      );
      const parsed = parseWasmContractSpec(
        remote.wasmBytes,
        `${network}:${remote.contractId.slice(0, 8)}... (${remote.wasmHash.slice(0, 8)}...)`
      );
      setFromSpec(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingRpc(false);
    }
  };

  const handleUploadWasm = async (
    file: File,
    target: "baseline" | "candidate"
  ) => {
    setError(null);
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const parsed = parseWasmContractSpec(buf, file.name);
      if (target === "baseline") {
        setFromSpec(parsed);
      } else {
        setToSpec(parsed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Header network={network} onNetworkChange={setNetwork} />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6">
        <SourceSelector
          baselineContractId={baselineContractId}
          baselineLabel={fromSpec.sourceLabel}
          candidateLabel={toSpec.sourceLabel}
          loadingRpc={loadingRpc}
          onBaselineContractChange={setBaselineContractId}
          onFetchBaselineRpc={handleFetchBaselineRpc}
          onUploadBaselineWasm={(f) => handleUploadWasm(f, "baseline")}
          onUploadCandidateWasm={(f) => handleUploadWasm(f, "candidate")}
          onLoadBreakingDemo={() => {
            setError(null);
            setFromSpec(DEMO_BASELINE_SPEC);
            setToSpec(DEMO_BREAKING_CANDIDATE);
          }}
          onLoadSafeDemo={() => {
            setError(null);
            setFromSpec(DEMO_BASELINE_SPEC);
            setToSpec(DEMO_SAFE_CANDIDATE);
          }}
        />

        {error && (
          <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <VerdictBanner report={report} />
        <FindingsList findings={report.findings} />
        <SchemaExplorer fromSpec={report.fromSpec} toSpec={report.toSpec} />
      </main>
    </div>
  );
}
