import { ShieldCheck } from "lucide-react";
import type { NetworkPreset } from "@soroban-upgrade-guard/core";

interface HeaderProps {
  network: NetworkPreset;
  onNetworkChange: (network: NetworkPreset) => void;
}

export function Header({ network, onNetworkChange }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-400 to-indigo-600 shadow-lg shadow-violet-500/20">
            <ShieldCheck className="h-5 w-5 text-slate-950" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-white">
                Soroban Upgrade Guard
              </span>
              <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[11px] font-medium text-violet-300">
                contractspecv0 Diff
              </span>
            </div>
            <p className="text-xs text-slate-400">
              WASM Storage Layout & ABI Compatibility Analyzer for Stellar
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1">
          {(["testnet", "mainnet"] as const).map((net) => (
            <button
              key={net}
              type="button"
              onClick={() => onNetworkChange(net)}
              className={`rounded-md px-3 py-1 text-xs font-semibold capitalize transition ${
                network === net
                  ? "bg-violet-500 text-slate-950"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {net}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}
