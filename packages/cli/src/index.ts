#!/usr/bin/env node
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  diffContractSpecs,
  fetchContractWasmFromRpc,
  fetchWasmByHashFromRpc,
  formatMarkdownReport,
  formatSarifReport,
  generateMigrationStub,
  parseWasmContractSpec,
  type NetworkPreset,
  type NormalizedContractSpec,
} from "@soroban-upgrade-guard/core";
import { formatDiffTerminal, formatSpecSummary } from "./format.js";

net.setDefaultAutoSelectFamily(false);

const CLI_VERSION = "0.1.0";
const VALID_NETWORKS = new Set<NetworkPreset>([
  "testnet",
  "mainnet",
  "futurenet",
  "local",
]);
const VALID_FORMATS = new Set([
  "terminal",
  "json",
  "markdown",
  "sarif",
  "migration",
]);
const VALID_FAIL_ON = new Set(["breaking", "warning", "none"]);

const BOOLEAN_FLAGS = new Set(["json", "help", "version"]);
const REPEATABLE_FLAGS = new Set(["ignore-rule", "ignore-symbol"]);
const VALUE_FLAGS = new Set([
  "network",
  "rpc",
  "from-wasm",
  "from-contract",
  "from-wasm-hash",
  "from-network",
  "from-rpc",
  "to-wasm",
  "to-contract",
  "to-wasm-hash",
  "to-network",
  "to-rpc",
  "format",
  "fail-on",
  "output",
  "config",
  "ignore-rule",
  "ignore-symbol",
]);

const SHORT_FLAGS: Record<string, string> = {
  h: "help",
  v: "version",
  o: "output",
};

export interface ParsedFlags {
  positional: string[];
  flags: Record<string, string | boolean | string[]>;
}

export function parseFlags(args: string[]): ParsedFlags {
  const positional: string[] = [];
  const flags: Record<string, string | boolean | string[]> = {};

  const setFlagValue = (key: string, val: string) => {
    if (REPEATABLE_FLAGS.has(key)) {
      const prev = flags[key];
      flags[key] = Array.isArray(prev) ? [...prev, val] : [val];
    } else {
      flags[key] = val;
    }
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--") {
      positional.push(...args.slice(i + 1));
      break;
    }

    if (arg.startsWith("--")) {
      const eqIdx = arg.indexOf("=");
      const key = eqIdx === -1 ? arg.slice(2) : arg.slice(2, eqIdx);
      const inlineVal = eqIdx === -1 ? undefined : arg.slice(eqIdx + 1);

      if (BOOLEAN_FLAGS.has(key)) {
        if (inlineVal !== undefined) {
          if (inlineVal === "true" || inlineVal === "false") {
            flags[key] = inlineVal === "true";
          } else {
            throw new Error(`Flag --${key} does not accept value "${inlineVal}"`);
          }
        } else {
          flags[key] = true;
        }
        continue;
      }

      if (VALUE_FLAGS.has(key)) {
        if (inlineVal !== undefined) {
          setFlagValue(key, inlineVal);
        } else {
          const next = args[i + 1];
          if (next === undefined || next.startsWith("-")) {
            throw new Error(`Flag --${key} requires a value`);
          }
          setFlagValue(key, next);
          i++;
        }
        continue;
      }

      throw new Error(`Unknown flag: --${key}`);
    }

    if (arg.startsWith("-") && arg.length > 1) {
      const shortKey = arg.slice(1);
      const mapped = SHORT_FLAGS[shortKey];
      if (!mapped) {
        throw new Error(`Unknown flag: ${arg}`);
      }
      if (BOOLEAN_FLAGS.has(mapped)) {
        flags[mapped] = true;
      } else {
        const next = args[i + 1];
        if (next === undefined || next.startsWith("-")) {
          throw new Error(`Flag ${arg} requires a value`);
        }
        setFlagValue(mapped, next);
        i++;
      }
      continue;
    }

    positional.push(arg);
  }

  return { positional, flags };
}

function getStringFlag(
  flags: ParsedFlags["flags"],
  key: string
): string | undefined {
  const val = flags[key];
  return typeof val === "string" ? val : undefined;
}

function getStringArrayFlag(
  flags: ParsedFlags["flags"],
  key: string
): string[] {
  const val = flags[key];
  if (Array.isArray(val)) return val;
  if (typeof val === "string") return [val];
  return [];
}

function parseNetwork(raw: string | undefined, fallback: NetworkPreset): NetworkPreset {
  if (!raw) return fallback;
  if (!VALID_NETWORKS.has(raw as NetworkPreset)) {
    throw new Error(
      `Invalid network "${raw}": expected one of ${Array.from(VALID_NETWORKS).join(", ")}`
    );
  }
  return raw as NetworkPreset;
}

function printHelp(topic?: string): string {
  if (topic === "inspect") {
    return `
Usage: soroban-upgrade-guard inspect <wasmPath | C... | 64-hex-wasm-hash> [options]

Options:
  --network <testnet|mainnet|futurenet|local>  Stellar network (default: testnet)
  --rpc <url>                                  Custom Soroban RPC URL
  --json                                       Output normalized spec JSON
  -o, --output <path>                          Write output to file
  -h, --help                                   Show help
`;
  }
  if (topic === "diff") {
    return `
Usage: soroban-upgrade-guard diff [options]

Baseline (one required):
  --from-wasm <path>                           Local baseline .wasm file
  --from-contract <C...>                       Deployed baseline contract ID
  --from-wasm-hash <hex64>                     Uploaded baseline WASM hash
  --from-network <testnet|mainnet|futurenet|local>
  --from-rpc <url>

Candidate (one required):
  --to-wasm <path>                             Local candidate .wasm file
  --to-contract <C...>                         Deployed candidate contract ID
  --to-wasm-hash <hex64>                       Uploaded candidate WASM hash
  --to-network <testnet|mainnet|futurenet|local>
  --to-rpc <url>

General Options:
  --network <testnet|mainnet|futurenet|local>  Default network (default: testnet)
  --rpc <url>                                  Default custom Soroban RPC URL
  --format <terminal|json|markdown|sarif|migration>  Output format (default: terminal)
  --fail-on <breaking|warning|none>            Exit code 1 threshold (default: breaking)
  -o, --output <path>                          Write output to file
  --config <path>                              Allowlist JSON file (default: .upgrade-guard.json if present)
  --ignore-rule <ruleId>                       Suppress a rule ID (repeatable)
  --ignore-symbol <symbol>                     Suppress a symbol (repeatable)
  -h, --help                                   Show help
`;
  }
  return `
soroban-upgrade-guard v${CLI_VERSION} — Soroban WASM Upgrade & Storage Compatibility Guard

Commands:
  inspect <target>   Extract & print contractspecv0 functions, structs, unions, enums, errors & events
  diff               Compare baseline vs candidate WASM/Contract for upgrade safety

Options:
  -h, --help         Show help (use "<command> --help" for command options)
  -v, --version      Print CLI version
`;
}

interface UpgradeGuardConfig {
  ignoreRules?: string[];
  ignoreSymbols?: string[];
}

function loadAllowlistConfig(configPath?: string): UpgradeGuardConfig {
  const resolved = configPath ?? path.resolve(process.cwd(), ".upgrade-guard.json");
  if (!existsSync(resolved)) {
    if (configPath) {
      throw new Error(`Config file not found: ${configPath}`);
    }
    return {};
  }
  const raw = JSON.parse(readFileSync(resolved, "utf8")) as UpgradeGuardConfig;
  return {
    ignoreRules: Array.isArray(raw.ignoreRules) ? raw.ignoreRules : [],
    ignoreSymbols: Array.isArray(raw.ignoreSymbols) ? raw.ignoreSymbols : [],
  };
}

async function loadSpec(params: {
  wasmPath?: string;
  contractId?: string;
  wasmHash?: string;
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
  if (params.wasmHash) {
    const remote = await fetchWasmByHashFromRpc(
      params.wasmHash,
      params.network,
      params.rpcUrl
    );
    return parseWasmContractSpec(
      remote.wasmBytes,
      `${params.network}:wasm:${remote.wasmHash.slice(0, 12)}...`
    );
  }
  throw new Error(
    "Expected a .wasm path, a Soroban contract ID (C...), or a 64-char hex WASM hash"
  );
}

export interface CliIo {
  stdout: (msg: string) => void;
  stderr: (msg: string) => void;
}

const DEFAULT_IO: CliIo = {
  stdout: (msg) => console.log(msg),
  stderr: (msg) => console.error(msg),
};

function emitOutput(
  content: string,
  outputPath: string | undefined,
  io: CliIo
): void {
  if (outputPath) {
    writeFileSync(outputPath, content.endsWith("\n") ? content : `${content}\n`, "utf8");
  } else {
    io.stdout(content);
  }
}

export async function runCli(
  argv: string[],
  io: CliIo = DEFAULT_IO
): Promise<number> {
  const [command, ...rest] = argv;
  if (!command || command === "--help" || command === "-h") {
    io.stdout(printHelp());
    return 0;
  }
  if (command === "--version" || command === "-v") {
    io.stdout(CLI_VERSION);
    return 0;
  }

  const { positional, flags } = parseFlags(rest);

  if (flags.help) {
    io.stdout(printHelp(command));
    return 0;
  }
  if (flags.version) {
    io.stdout(CLI_VERSION);
    return 0;
  }

  const defaultNetwork = parseNetwork(getStringFlag(flags, "network"), "testnet");
  const defaultRpcUrl = getStringFlag(flags, "rpc");
  const outputPath = getStringFlag(flags, "output");

  if (command === "inspect") {
    const target = positional[0];
    if (!target) throw new Error("Missing <wasmPathOrContractId>");
    const isContractId = /^C[A-Z2-7]{55}$/.test(target);
    const isWasmHash = /^[0-9a-fA-F]{64}$/.test(target);
    const spec = await loadSpec({
      wasmPath: !isContractId && !isWasmHash ? target : undefined,
      contractId: isContractId ? target : undefined,
      wasmHash: isWasmHash ? target : undefined,
      network: defaultNetwork,
      rpcUrl: defaultRpcUrl,
    });

    const rendered = flags.json
      ? JSON.stringify(spec, null, 2)
      : formatSpecSummary(spec);
    emitOutput(rendered, outputPath, io);
    return 0;
  }

  if (command === "diff") {
    const fromWasm = getStringFlag(flags, "from-wasm");
    const fromContract = getStringFlag(flags, "from-contract");
    const fromWasmHash = getStringFlag(flags, "from-wasm-hash");
    const toWasm = getStringFlag(flags, "to-wasm");
    const toContract = getStringFlag(flags, "to-contract");
    const toWasmHash = getStringFlag(flags, "to-wasm-hash");

    if (!fromWasm && !fromContract && !fromWasmHash) {
      throw new Error(
        "Missing baseline: specify --from-wasm, --from-contract, or --from-wasm-hash"
      );
    }
    if (!toWasm && !toContract && !toWasmHash) {
      throw new Error(
        "Missing candidate: specify --to-wasm, --to-contract, or --to-wasm-hash"
      );
    }

    const format = getStringFlag(flags, "format") ?? "terminal";
    if (!VALID_FORMATS.has(format)) {
      throw new Error(
        `Invalid --format "${format}": expected one of ${Array.from(VALID_FORMATS).join(", ")}`
      );
    }

    const failOn = getStringFlag(flags, "fail-on") ?? "breaking";
    if (!VALID_FAIL_ON.has(failOn)) {
      throw new Error(
        `Invalid --fail-on "${failOn}": expected one of ${Array.from(VALID_FAIL_ON).join(", ")}`
      );
    }

    const fromNetwork = parseNetwork(
      getStringFlag(flags, "from-network"),
      defaultNetwork
    );
    const toNetwork = parseNetwork(
      getStringFlag(flags, "to-network"),
      defaultNetwork
    );
    const fromRpcUrl = getStringFlag(flags, "from-rpc") ?? defaultRpcUrl;
    const toRpcUrl = getStringFlag(flags, "to-rpc") ?? defaultRpcUrl;

    const config = loadAllowlistConfig(getStringFlag(flags, "config"));
    const ignoreRules = [
      ...(config.ignoreRules ?? []),
      ...getStringArrayFlag(flags, "ignore-rule"),
    ];
    const ignoreSymbols = [
      ...(config.ignoreSymbols ?? []),
      ...getStringArrayFlag(flags, "ignore-symbol"),
    ];

    const [fromSpec, toSpec] = await Promise.all([
      loadSpec({
        wasmPath: fromWasm,
        contractId: fromContract,
        wasmHash: fromWasmHash,
        network: fromNetwork,
        rpcUrl: fromRpcUrl,
      }),
      loadSpec({
        wasmPath: toWasm,
        contractId: toContract,
        wasmHash: toWasmHash,
        network: toNetwork,
        rpcUrl: toRpcUrl,
      }),
    ]);

    const report = diffContractSpecs(fromSpec, toSpec, {
      ignoreRules,
      ignoreSymbols,
    });

    let rendered: string;
    if (format === "json") {
      rendered = JSON.stringify(report, null, 2);
    } else if (format === "markdown") {
      rendered = formatMarkdownReport(report);
    } else if (format === "sarif") {
      rendered = JSON.stringify(formatSarifReport(report), null, 2);
    } else if (format === "migration") {
      rendered = generateMigrationStub(report);
    } else {
      rendered = formatDiffTerminal(report);
    }

    emitOutput(rendered, outputPath, io);

    if (
      (failOn === "breaking" && report.summary.breakingCount > 0) ||
      (failOn === "warning" &&
        (report.summary.breakingCount > 0 || report.summary.warningCount > 0))
    ) {
      return 1;
    }
    return 0;
  }

  throw new Error(`Unknown command: ${command}`);
}

function isDirectExecution(): boolean {
  if (!process.argv[1]) return false;
  try {
    return (
      realpathSync(process.argv[1]) ===
      realpathSync(fileURLToPath(import.meta.url))
    );
  } catch {
    return false;
  }
}

if (isDirectExecution()) {
  runCli(process.argv.slice(2))
    .then((code) => {
      if (code !== 0) process.exit(code);
    })
    .catch((err) => {
      console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    });
}
