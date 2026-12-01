#!/usr/bin/env node
import { readFileSync } from "node:fs";
import net from "node:net";
import {
  diffContractSpecs,
  fetchContractWasmFromRpc,
  formatMarkdownReport,
  formatSarifReport,
  parseWasmContractSpec,
  type NetworkPreset,
  type NormalizedContractSpec,
} from "@soroban-upgrade-guard/core";
import { formatDiffTerminal, formatSpecSummary } from "./format.js";

net.setDefaultAutoSelectFamily(false);

function parseFlags(args: string[]): {
  positional: string[];
  flags: Record<string, string | boolean>;
} {
  const positional: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const next = args[i + 1];
      if (next && !next.startsWith("--")) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

function printHelp(): void {
  console.log(`
soroban-upgrade-guard — Soroban WASM Upgrade & Storage Compatibility Guard

Commands:
  inspect <wasmPathOrContractId>   Extract & print contractspecv0 functions, structs, unions & enums
  diff                             Compare baseline vs candidate WASM/Contract for upgrade safety

Options for inspect:
  --network <testnet|mainnet>      Stellar network when inspecting a C... contract ID (default: testnet)
  --rpc <url>                      Custom Soroban RPC URL
  --json                           Output normalized spec JSON

Options for diff:
  --from-wasm <path>               Baseline local .wasm file
  --from-contract <C...>           Baseline deployed Soroban contract ID
  --to-wasm <path>                 Candidate local .wasm file
  --to-contract <C...>             Candidate deployed Soroban contract ID
  --network <testnet|mainnet>      Stellar network for contract IDs (default: testnet)
  --rpc <url>                      Custom Soroban RPC URL
  --format <terminal|json|markdown|sarif>   Output format (default: terminal)
  --fail-on <breaking|warning|none>         Exit with code 1 on severity (default: breaking)
`);
}

async function loadSpec(params: {
  wasmPath?: string;
  contractId?: string;
  network: NetworkPreset;
  rpcUrl?: string;
}): Promise<NormalizedContractSpec> {
  if (params.wasmPath) {
    const bytes = new Uint8Array(readFileSync(params.wasmPath));
    return parseWasmContractSpec(bytes, params.wasmPath);
  }
  if (params.contractId) {
    const remote = await fetchContractWasmFromRpc(
      params.contractId,
      params.network,
      params.rpcUrl
    );
    return parseWasmContractSpec(
      remote.wasmBytes,
      `${params.network}:${params.contractId} (${remote.wasmHash.slice(0, 8)}...)`
    );
  }
  throw new Error("Expected either a .wasm path or a Soroban contract ID");
}

async function run(): Promise<void> {
  const [, , command, ...rest] = process.argv;
  if (!command || command === "--help" || command === "-h") {
    printHelp();
    return;
  }

  const { positional, flags } = parseFlags(rest);
  const network = (
    flags.network === "mainnet" ? "mainnet" : "testnet"
  ) as NetworkPreset;
  const rpcUrl = typeof flags.rpc === "string" ? flags.rpc : undefined;

  if (command === "inspect") {
    const target = positional[0];
    if (!target) throw new Error("Missing <wasmPathOrContractId>");
    const isContractId = /^C[A-Z0-9]{55}$/.test(target);
    const spec = await loadSpec({
      wasmPath: isContractId ? undefined : target,
      contractId: isContractId ? target : undefined,
      network,
      rpcUrl,
    });

    if (flags.json) {
      console.log(JSON.stringify(spec, null, 2));
    } else {
      console.log(formatSpecSummary(spec));
    }
    return;
  }

  if (command === "diff") {
    const fromWasm =
      typeof flags["from-wasm"] === "string" ? flags["from-wasm"] : undefined;
    const fromContract =
      typeof flags["from-contract"] === "string"
        ? flags["from-contract"]
        : undefined;
    const toWasm =
      typeof flags["to-wasm"] === "string" ? flags["to-wasm"] : undefined;
    const toContract =
      typeof flags["to-contract"] === "string"
        ? flags["to-contract"]
        : undefined;

    if (!fromWasm && !fromContract) {
      throw new Error("Missing baseline: specify --from-wasm or --from-contract");
    }
    if (!toWasm && !toContract) {
      throw new Error("Missing candidate: specify --to-wasm or --to-contract");
    }

    const [fromSpec, toSpec] = await Promise.all([
      loadSpec({ wasmPath: fromWasm, contractId: fromContract, network, rpcUrl }),
      loadSpec({ wasmPath: toWasm, contractId: toContract, network, rpcUrl }),
    ]);

    const report = diffContractSpecs(fromSpec, toSpec);
    const format =
      typeof flags.format === "string" ? flags.format : "terminal";

    if (format === "json") {
      console.log(JSON.stringify(report, null, 2));
    } else if (format === "markdown") {
      console.log(formatMarkdownReport(report));
    } else if (format === "sarif") {
      console.log(JSON.stringify(formatSarifReport(report), null, 2));
    } else {
      console.log(formatDiffTerminal(report));
    }

    const failOn =
      typeof flags["fail-on"] === "string" ? flags["fail-on"] : "breaking";
    if (
      (failOn === "breaking" && report.summary.breakingCount > 0) ||
      (failOn === "warning" &&
        (report.summary.breakingCount > 0 || report.summary.warningCount > 0))
    ) {
      process.exit(1);
    }
    return;
  }

  throw new Error(`Unknown command: ${command}`);
}

run().catch((err) => {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
