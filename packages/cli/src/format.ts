import type {
  NormalizedContractSpec,
  Severity,
  UpgradeDiffReport,
  Verdict,
} from "@soroban-upgrade-guard/core";

const ANSI = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  cyan: "\x1b[36m",
};

function colorVerdict(verdict: Verdict): string {
  switch (verdict) {
    case "SAFE":
      return `${ANSI.green}${ANSI.bold}SAFE${ANSI.reset}`;
    case "WARN":
      return `${ANSI.yellow}${ANSI.bold}WARN${ANSI.reset}`;
    case "BLOCK":
      return `${ANSI.red}${ANSI.bold}BLOCK${ANSI.reset}`;
  }
}

function colorSeverity(sev: Severity): string {
  switch (sev) {
    case "safe":
      return `${ANSI.green}SAFE${ANSI.reset}`;
    case "warning":
      return `${ANSI.yellow}WARN${ANSI.reset}`;
    case "breaking":
      return `${ANSI.red}BREAKING${ANSI.reset}`;
  }
}

export function formatSpecSummary(spec: NormalizedContractSpec): string {
  const lines: string[] = [];
  lines.push("");
  lines.push(
    `${ANSI.bold}${ANSI.cyan}Soroban Upgrade Guard${ANSI.reset} — Contract Spec (${spec.sourceLabel})`
  );
  lines.push(
    `Functions: ${spec.functions.length}  Structs: ${spec.structs.length}  Unions/DataKeys: ${spec.unions.length}  Enums: ${spec.enums.length}  Errors: ${spec.errorEnums.length}`
  );
  lines.push("");

  if (spec.functions.length > 0) {
    lines.push(`${ANSI.bold}Exported Functions:${ANSI.reset}`);
    for (const fn of spec.functions) {
      const args = fn.inputs.map((i) => `${i.name}: ${i.type}`).join(", ");
      const ret = fn.outputs.length > 0 ? ` -> ${fn.outputs.join(", ")}` : "";
      lines.push(`  • ${fn.name}(${args})${ret}`);
    }
    lines.push("");
  }

  if (spec.structs.length > 0 || spec.unions.length > 0 || spec.enums.length > 0) {
    lines.push(`${ANSI.bold}Storage & Contract Types:${ANSI.reset}`);
    for (const s of spec.structs) {
      lines.push(
        `  • struct ${s.name} { ${s.fields.map((f) => `${f.name}: ${f.type}`).join(", ")} }`
      );
    }
    for (const u of spec.unions) {
      lines.push(
        `  • union ${u.name} { ${u.cases.map((c) => (c.kind === "void" ? c.name : `${c.name}(${c.types.join(", ")})`)).join(" | ")} }`
      );
    }
    for (const e of spec.enums) {
      lines.push(
        `  • enum ${e.name} { ${e.cases.map((c) => `${c.name}=${c.value}`).join(", ")} }`
      );
    }
    lines.push("");
  }

  return lines.join("\n");
}

export function formatDiffTerminal(report: UpgradeDiffReport): string {
  const lines: string[] = [];
  lines.push("");
  lines.push(
    `${ANSI.bold}${ANSI.cyan}Soroban Upgrade Guard${ANSI.reset} — Compatibility Report`
  );
  lines.push(`Baseline:  ${report.fromLabel}`);
  lines.push(`Candidate: ${report.toLabel}`);
  lines.push(
    `Verdict:   ${colorVerdict(report.verdict)}  (${report.summary.breakingCount} breaking, ${report.summary.warningCount} warning, ${report.summary.safeCount} safe)`
  );
  lines.push("");

  if (report.findings.length === 0) {
    lines.push(`${ANSI.green}No schema or ABI differences detected.${ANSI.reset}`);
    lines.push("");
    return lines.join("\n");
  }

  for (const f of report.findings) {
    lines.push(
      `  [${f.id}] ${colorSeverity(f.severity)}  ${ANSI.bold}${f.title}${ANSI.reset} (${f.category})`
    );
    lines.push(`         ${ANSI.dim}${f.detail}${ANSI.reset}`);
    if (f.severity !== "safe") {
      lines.push(`         Fix: ${f.remediation}`);
    }
  }
  lines.push("");
  return lines.join("\n");
}
