# Contributing to Soroban Upgrade Guard

Welcome! **Soroban Upgrade Guard** is an open-source WASM binary upgrade safety and storage layout compatibility analyzer for Stellar's **Soroban** smart contract platform. We welcome contributions from the Stellar community and **Stellar Wave Program** participants.

Whether you're fixing a bug, adding a new `contractspecv0` compatibility rule, improving the CLI or GitHub Action, or polishing the Web Inspector, this guide will help you get started quickly.

---

## Stellar Wave Program Contributors

If you are participating in the **Stellar Wave Program**:

1. Look for open issues labeled `wave` along with a difficulty tier:
   - `good first issue` — Small, self-contained tasks ideal for getting familiar with the codebase.
   - `intermediate` — Feature additions or integrations spanning one or two packages.
   - `advanced` — Deep engine, XDR/WASM parser, or Rust migration codegen work.
2. Comment on an issue to claim it before opening a PR so two contributors don't duplicate work.
3. Keep each PR scoped to a single issue and include `Closes #<issue-number>` in the PR description.

---

## Prerequisites

- **Node.js** `v22+`
- **pnpm** `v12+` (CI uses `12.23.0`)

---

## Local Setup & Verification

1. **Clone and install dependencies:**
   ```bash
   git clone https://github.com/devOgazi/soroban-upgrade-guard.git
   cd soroban-upgrade-guard
   pnpm install --config.dangerously-allow-all-builds=true
   ```

2. **Build all packages:**
   ```bash
   pnpm run build
   ```
   > **Note:** `@soroban-upgrade-guard/cli` tests import built artifacts from `@soroban-upgrade-guard/core`. If you modify `packages/core`, run `pnpm --filter @soroban-upgrade-guard/core build` before running `pnpm --filter @soroban-upgrade-guard/cli test`.

3. **Run tests:**
   ```bash
   # Run all core and CLI tests
   pnpm run test

   # Or run package suites individually
   pnpm --filter @soroban-upgrade-guard/core test
   pnpm --filter @soroban-upgrade-guard/cli test
   ```

4. **Launch the Web Inspector locally:**
   ```bash
   pnpm run dev:web
   ```

---

## Monorepo Structure

```text
soroban-upgrade-guard/
├── action.yml                       # Composite GitHub Action for PR gating & SARIF upload
├── .github/workflows/ci.yml         # CI workflow (core tests, CLI tests, all builds)
├── packages/
│   ├── core/                        # @soroban-upgrade-guard/core (Node + browser SDK)
│   │   └── src/
│   │       ├── wasm-parser.ts       # WASM section parser + ScSpecEntry XDR decoder
│   │       ├── rpc-fetcher.ts       # Live ContractCode WASM fetcher via Soroban RPC
│   │       ├── diff-engine.ts       # Struct, Union/DataKey, Enum, Error & ABI rules
│   │       ├── migration-codegen.ts # Rust soroban_sdk migration stub generator
│   │       ├── reporters.ts         # Markdown PR comment & SARIF 2.1.0 exporters
│   │       ├── types.ts             # Shared TypeScript interfaces
│   │       └── __tests__/           # Vitest unit suites
│   └── cli/                         # @soroban-upgrade-guard/cli (inspect & diff CLI)
│       └── src/
│           ├── index.ts             # CLI entrypoint & flag parsing
│           ├── format.ts            # ANSI terminal formatter
│           └── __tests__/           # Vitest CLI suites
└── apps/
    └── web/                         # @soroban-upgrade-guard/web (React + Vite Inspector)
        └── src/
            ├── App.tsx
            ├── lib/demo-specs.ts    # Built-in demo presets
            └── components/          # UI components (SourceSelector, VerdictBanner, etc.)
```

---

## How to Add a Compatibility Rule

All compatibility rules live in `@soroban-upgrade-guard/core`. Follow these steps to add a new rule:

1. **Register rule metadata** in `RULE_METADATA` inside [`packages/core/src/diff-engine.ts`](packages/core/src/diff-engine.ts):
   - Choose a descriptive `SUG_*` rule ID (e.g., `SUG_EVENT_REMOVED`).
   - Provide `name`, `shortDescription`, and `defaultLevel` (`"error"`, `"warning"`, or `"note"`).
2. **Emit the finding** inside `diffContractSpecs()` in [`packages/core/src/diff-engine.ts`](packages/core/src/diff-engine.ts):
   - Reuse existing helper functions and follow the severity conventions (`"breaking"`, `"warning"`, `"safe"`).
   - Provide clear, actionable `message` and `remediation` guidance.
3. **Add unit tests** in [`packages/core/src/__tests__/diff-engine.test.ts`](packages/core/src/__tests__/diff-engine.test.ts) covering both triggering and non-triggering cases.
4. **Verify reporters & CLI output** by running:
   - `pnpm --filter @soroban-upgrade-guard/core test` (includes `reporters.test.ts` for Markdown and SARIF 2.1.0).
   - `pnpm --filter @soroban-upgrade-guard/core build && pnpm --filter @soroban-upgrade-guard/cli test`.
5. **Update documentation** by adding the new rule to the **Compatibility Rule Matrix** in [`README.md`](README.md).

---

## Pull Request & Commit Conventions

- **Commit messages:** Use [Conventional Commits](https://www.conventionalcommits.org/) scoped to the area you changed:
  - `feat(core): ...`
  - `fix(cli): ...`
  - `feat(web): ...`
  - `docs: ...`
  - `test(core): ...`
- **Before opening a PR:**
  - Ensure `pnpm run build` and `pnpm run test` pass locally with zero errors.
  - Keep changes focused on the linked issue; avoid unrelated refactors.
  - Add or update unit tests for any behavioral change.
