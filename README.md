# Soroban Upgrade Guard

[![Soroban Upgrade Guard CI](https://github.com/devOgazi/soroban-upgrade-guard/actions/workflows/ci.yml/badge.svg)](https://github.com/devOgazi/soroban-upgrade-guard/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
[![Stellar Soroban](https://img.shields.io/badge/Stellar-Soroban%20WASM-8B5CF6.svg)](https://soroban.stellar.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6.svg)](packages/core)

**Soroban Upgrade Guard** (`soroban-upgrade-guard`) is a **WASM binary upgrade safety and storage layout compatibility analyzer** for Stellar's **Soroban** smart contract platform. It extracts and decodes embedded `contractspecv0` XDR schemas directly from compiled `.wasm` binaries (or live deployed contracts via Soroban RPC) and flags breaking storage, enum discriminant, and ABI changes before an upgrade bricks live on-chain state.

---

## Table of Contents

- [Why Soroban Upgrades Need Storage Compatibility Checks](#why-soroban-upgrades-need-storage-compatibility-checks)
- [Compatibility Rule Matrix](#compatibility-rule-matrix)
- [System Architecture](#system-architecture)
- [CLI Reference (`@soroban-upgrade-guard/cli`)](#cli-reference-soroban-upgrade-guardcli)
- [GitHub Actions CI PR Gate](#github-actions-ci-pr-gate)
- [Core SDK Reference (`@soroban-upgrade-guard/core`)](#core-sdk-reference-soroban-upgrade-guardcore)
- [Live Web Inspector (`@soroban-upgrade-guard/web`)](#live-web-inspector-soroban-upgrade-guardweb)
- [Monorepo Structure](#monorepo-structure)
- [Quickstart & Testing](#quickstart--testing)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

---

## Why Soroban Upgrades Need Storage Compatibility Checks

Soroban contracts upgrade in-place via `env.deployer().update_current_contract_wasm(new_wasm_hash)`. When a contract upgrades, **all existing Persistent and Instance ledger entries remain serialized in their old XDR format**.

If your new WASM binary changes:
- A `#[contracttype]` **struct** field name, field type, or adds a required field without migration,
- A `#[contracttype]` **union / `DataKey`** variant name or tuple payload type,
- A `#[repr(u32)]` **enum** discriminant value (e.g., inserting a new variant at index `0`),
- Or an exported **function** signature or `#[contracterror]` code,

the upgraded contract can **panic on deserialization** or **silently misinterpret stored state**, locking user funds. Unlike Solidity (which has OpenZeppelin Upgrades Plugins), Soroban lacked a binary-level compatibility guard — `soroban-upgrade-guard` fills that gap.

---

## Compatibility Rule Matrix

| Category | Change Detected | Severity | Verdict Impact |
|---|---|---|---|
| **Structs** (`#[contracttype]`) | Struct removed | `breaking` | `BLOCK` |
| **Structs** | Field removed or renamed | `breaking` | `BLOCK` |
| **Structs** | Field type changed (e.g. `u32` → `u64`) | `breaking` | `BLOCK` |
| **Structs** | New field added to existing struct | `breaking` | `BLOCK` |
| **Structs** | Named struct field reordered (`ScVal::Map`) | `safe` | `SAFE` |
| **Structs** | Tuple struct field reordered (`ScVal::Vec`) | `breaking` | `BLOCK` |
| **Structs** | Brand-new struct added | `safe` | `SAFE` |
| **UDTs** | UDT kind changed (e.g. struct → union) | `breaking` | `BLOCK` |
| **Unions / `DataKey`** | Union removed | `breaking` | `BLOCK` |
| **Unions / `DataKey`** | Variant removed or renamed | `breaking` | `BLOCK` |
| **Unions / `DataKey`** | Variant payload (`void` vs `tuple`) or types changed | `breaking` | `BLOCK` |
| **Unions / `DataKey`** | New variant appended | `safe` | `SAFE` |
| **C-like Enums** (`#[repr(u32)]`) | Enum or variant removed | `breaking` | `BLOCK` |
| **C-like Enums** | Discriminant integer shifted or reused | `breaking` | `BLOCK` |
| **C-like Enums** | New variant appended | `safe` | `SAFE` |
| **Functions (ABI)** | Exported function removed | `breaking` | `BLOCK` |
| **Functions (ABI)** | Input types or return type changed | `breaking` | `BLOCK` |
| **Functions (ABI)** | Parameter renamed or `__constructor` changed | `warning` | `WARN` |
| **Functions (ABI)** | New function added | `safe` | `SAFE` |
| **Error Enums** (`#[contracterror]`) | Error code numeric value changed or reused | `breaking` | `BLOCK` |
| **Error Enums** | Error enum or variant removed | `warning` | `WARN` |
| **Events & EnvMeta** | Contract event removed/changed or protocol version changed | `warning` | `WARN` |

---

## System Architecture

```mermaid
flowchart LR
    Live["Live Contract (Testnet / Mainnet RPC)"] -->|"fetchContractWasmFromRpc()"| Parser["WASM contractspecv0 Parser"]
    Local["Candidate .wasm Binary"] -->|"extractWasmCustomSections()"| Parser
    Parser -->|"NormalizedContractSpec"| Diff["diffContractSpecs() Engine"]
    Diff -->|"Verdict: SAFE / WARN / BLOCK"| CLI["CLI CI Gate (exit 1 on BLOCK)"]
    Diff --> Markdown["Markdown PR Comment Reporter"]
    Diff --> SARIF["SARIF 2.1.0 Code Scanning Reporter"]
    Diff --> Web["Interactive Web Inspector"]
```

---

## CLI Reference (`@soroban-upgrade-guard/cli`)

Source: [`packages/cli/src/`](packages/cli/src)

### Commands

| Command | Description |
|---|---|
| `inspect <wasmPathOrContractId>` | Extracts and prints functions, structs, unions/`DataKey`s, enums, and errors |
| `diff` | Compares baseline vs. candidate WASM/Contract and enforces `--fail-on` exit code |

### Flags

| Flag | Default | Description |
|---|---|---|
| `--from-wasm <path>` | — | Baseline local `.wasm` file |
| `--from-contract <C...>` | — | Baseline deployed Soroban contract ID |
| `--from-wasm-hash <hex64>` | — | Baseline uploaded WASM hash |
| `--from-network <net>` | `--network` | Network override for baseline (`testnet\|mainnet\|futurenet\|local`) |
| `--from-rpc <url>` | `--rpc` | Custom RPC URL for baseline |
| `--to-wasm <path>` | — | Candidate local `.wasm` file |
| `--to-contract <C...>` | — | Candidate deployed Soroban contract ID |
| `--to-wasm-hash <hex64>` | — | Candidate uploaded WASM hash |
| `--to-network <net>` | `--network` | Network override for candidate (`testnet\|mainnet\|futurenet\|local`) |
| `--to-rpc <url>` | `--rpc` | Custom RPC URL for candidate |
| `--network <net>` | `testnet` | Default Stellar network (`testnet\|mainnet\|futurenet\|local`) |
| `--rpc <url>` | Network default | Default custom Soroban RPC URL |
| `--format <fmt>` | `terminal` | Output format (`terminal\|json\|markdown\|sarif\|migration`) |
| `--fail-on <level>` | `breaking` | Exit with code `1` when threshold is met (`breaking\|warning\|none`) |
| `-o, --output <path>` | stdout | Write output to a file |
| `--config <path>` | `.upgrade-guard.json` | JSON allowlist (`{ "ignoreRules": [...], "ignoreSymbols": [...] }`) |
| `--ignore-rule <id>` | — | Suppress a rule ID (repeatable) |
| `--ignore-symbol <sym>` | — | Suppress a symbol (repeatable) |
| `--json` | `false` | JSON output for `inspect` |

### Verified Live Testnet Diff Example

```bash
node packages/cli/dist/index.js diff \
  --from-contract CCBW65LH6QB6N5ORT2WSMQZ2XUU7ZFGUJTPRYIJLB77UBZCKABRMUCPI \
  --to-wasm path/to/payrail_escrow.wasm \
  --network testnet
```

---

## GitHub Actions CI PR Gate

Block unsafe contract upgrades automatically on every pull request:

```yaml
- name: Check Soroban Upgrade Compatibility
  run: |
    npx @soroban-upgrade-guard/cli diff \
      --from-contract ${{ secrets.MAINNET_CONTRACT_ID }} \
      --to-wasm target/wasm32v1-none/release/my_contract.wasm \
      --network mainnet \
      --format markdown \
      --fail-on breaking > upgrade-report.md
```

Or output `--format sarif` and upload directly to GitHub Code Scanning via `github/codeql-action/upload-sarif@v3`, or `--format migration` to generate a Rust `soroban_sdk` storage migration stub.

You can also use the included composite GitHub Action ([`action.yml`](action.yml)) directly in workflows:

```yaml
- uses: devOgazi/soroban-upgrade-guard@main
  with:
    from-contract: ${{ secrets.MAINNET_CONTRACT_ID }}
    to-wasm: target/wasm32v1-none/release/my_contract.wasm
    network: mainnet
    comment-pr: "true"
    sarif-file: upgrade-guard.sarif
```

---

## Core SDK Reference (`@soroban-upgrade-guard/core`)

Source: [`packages/core/src/`](packages/core/src) — works in both **Node.js** and **browser** environments.

```ts
import {
  diffContractSpecs,
  fetchContractWasmFromRpc,
  formatMarkdownReport,
  parseWasmContractSpec,
} from "@soroban-upgrade-guard/core";
import { readFileSync } from "node:fs";

// 1. Fetch live baseline WASM from Soroban RPC
const live = await fetchContractWasmFromRpc("C...", "mainnet");
const baselineSpec = parseWasmContractSpec(live.wasmBytes, "mainnet-live");

// 2. Parse local candidate WASM binary
const candidateBytes = new Uint8Array(readFileSync("target/wasm32v1-none/release/contract.wasm"));
const candidateSpec = parseWasmContractSpec(candidateBytes, "pr-build.wasm");

// 3. Run compatibility diff
const report = diffContractSpecs(baselineSpec, candidateSpec);
console.log(report.verdict); // "SAFE" | "WARN" | "BLOCK"
console.log(formatMarkdownReport(report));
```

---

## Live Web Inspector (`@soroban-upgrade-guard/web`)

Source: [`apps/web/src/`](apps/web/src)

- **Live RPC + `.wasm` Upload:** Fetch any deployed Testnet or Mainnet contract directly in the browser or drag/upload `.wasm` binaries.
- **1-Click Demo Presets:** Built-in **Breaking Storage Demo** and **Safe Upgrade Demo** presets to inspect how `DataKey` removals, enum discriminant shifts, and struct field mutations are caught.
- **Verdict & PR Comment Export:** Displays `SAFE` / `WARN` / `BLOCK` verdict banner, remediation cards, side-by-side `contractspecv0` schema explorer, and one-click Markdown PR report copy.

---

## Monorepo Structure

```text
soroban-upgrade-guard/
├── .github/workflows/
│   └── ci.yml                       # Core unit tests + Core, CLI & Web builds
├── packages/
│   ├── core/
│   │   ├── src/
│   │   │   ├── wasm-parser.ts       # WASM section parser + ScSpecEntry XDR decoder
│   │   │   ├── rpc-fetcher.ts       # Live ContractCode WASM fetcher via Soroban RPC
│   │   │   ├── diff-engine.ts       # Struct, Union/DataKey, Enum, Error & ABI rules
│   │   │   ├── reporters.ts         # Markdown PR comment & SARIF 2.1.0 exporters
│   │   │   ├── types.ts
│   │   │   └── __tests__/           # Vitest unit suites (5 tests)
│   │   └── package.json
│   └── cli/
│       ├── src/
│       │   ├── index.ts             # inspect & diff CI gate
│       │   └── format.ts            # ANSI terminal formatter
│       └── package.json
├── apps/
│   └── web/
│       └── src/
│           ├── App.tsx
│           ├── lib/demo-specs.ts
│           └── components/          # Header, SourceSelector, VerdictBanner,
│                                    # FindingsList, SchemaExplorer
├── package.json
├── pnpm-workspace.yaml
└── LICENSE                          # Apache-2.0
```

---

## Quickstart & Testing

### Prerequisites
- **Node.js** `v22+`
- **pnpm** `v12+`

### Install, Test & Build
```bash
pnpm install --config.dangerously-allow-all-builds=true
pnpm run test
pnpm run build
```

### Launch the Web Inspector
```bash
pnpm run dev:web
```

---

## Roadmap

1. **M1 — `contractspecv0` Parser, Diff Engine, CLI & Web UI**: Binary WASM spec decoding, RPC fetcher, Markdown/SARIF reporters, CI exit gating, and web inspector.
2. **M2 — Storage Migration Codegen**: Generates Rust `soroban_sdk` migration stubs (`--format migration` / `generateMigrationStub()`) for breaking struct, union, and enum changes.
3. **M3 — Composite GitHub Action**: [`action.yml`](action.yml) composite GitHub Action with PR comment posting and SARIF export.

---

## Contributing

Contributions are welcome, including from **Stellar Wave Program** participants! Please read [`CONTRIBUTING.md`](CONTRIBUTING.md) for local setup, test commands, and how to add new `contractspecv0` compatibility rules.

---

## License

Licensed under the [Apache License, Version 2.0](LICENSE).
