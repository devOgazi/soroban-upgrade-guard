import { RULE_METADATA } from "./diff-engine.js";
import type { UpgradeDiffReport } from "./types.js";

const VERDICT_ICON: Record<UpgradeDiffReport["verdict"], string> = {
  SAFE: "✅ SAFE",
  WARN: "⚠️ WARN",
  BLOCK: "🛑 BLOCK",
};

function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function sanitizeArtifactUri(rawLabel: string): string {
  const cleaned = rawLabel
    .trim()
    .replace(/^\/+/, "")
    .replace(/[^a-zA-Z0-9._/-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned.length > 0 ? cleaned : "contract.wasm";
}

/**
 * Render an UpgradeDiffReport as Markdown suitable for GitHub PR comments.
 */
export function formatMarkdownReport(report: UpgradeDiffReport): string {
  const lines: string[] = [];
  lines.push(`## Soroban Upgrade Guard — ${VERDICT_ICON[report.verdict]}`);
  lines.push("");
  lines.push(`- **Baseline:** \`${report.fromLabel}\``);
  lines.push(`- **Candidate:** \`${report.toLabel}\``);
  lines.push(
    `- **Summary:** ${report.summary.breakingCount} breaking · ${report.summary.warningCount} warning · ${report.summary.safeCount} safe`
  );
  lines.push("");

  if (report.findings.length === 0) {
    lines.push("No schema or ABI differences detected.");
    return lines.join("\n");
  }

  lines.push("| ID | Rule | Severity | Category | Symbol | Finding | Remediation |");
  lines.push("|---|---|---|---|---|---|---|");
  for (const f of report.findings) {
    const findingText = escapeMarkdownCell(`${f.title} — ${f.detail}`);
    const remediationText = escapeMarkdownCell(f.remediation);
    const symbolText = escapeMarkdownCell(f.symbol);
    lines.push(
      `| \`${f.id}\` | \`${f.ruleId}\` | **${f.severity.toUpperCase()}** | \`${f.category}\` | \`${symbolText}\` | ${findingText} | ${remediationText} |`
    );
  }
  lines.push("");
  return lines.join("\n");
}

export interface SarifReportOptions {
  artifactUri?: string;
}

/**
 * Render an UpgradeDiffReport as a SARIF 2.1.0 log for GitHub Code Scanning.
 */
export function formatSarifReport(
  report: UpgradeDiffReport,
  options?: SarifReportOptions
): Record<string, unknown> {
  const nonSafe = report.findings.filter((f) => f.severity !== "safe");
  const uri = sanitizeArtifactUri(options?.artifactUri ?? report.toLabel);

  const seenRules = new Set<string>();
  const rules: Array<Record<string, unknown>> = [];
  for (const f of nonSafe) {
    if (seenRules.has(f.ruleId)) continue;
    seenRules.add(f.ruleId);
    const meta = RULE_METADATA[f.ruleId];
    rules.push({
      id: f.ruleId,
      name: meta?.name ?? f.ruleId,
      shortDescription: {
        text: meta?.shortDescription ?? f.title,
      },
      defaultConfiguration: {
        level:
          meta?.defaultLevel ??
          (f.severity === "breaking" ? "error" : "warning"),
      },
    });
  }

  const results = nonSafe.map((f) => ({
    ruleId: f.ruleId,
    level: f.severity === "breaking" ? "error" : "warning",
    message: {
      text: `${f.title}: ${f.detail} Remediation: ${f.remediation}`,
    },
    locations: [
      {
        physicalLocation: {
          artifactLocation: {
            uri,
          },
        },
      },
    ],
  }));

  return {
    version: "2.1.0",
    $schema:
      "https://raw.githubusercontent.com/oasis-tcs/sarif-spec/master/Schemata/sarif-schema-2.1.0.json",
    runs: [
      {
        tool: {
          driver: {
            name: "soroban-upgrade-guard",
            version: "0.1.0",
            informationUri:
              "https://github.com/devOgazi/soroban-upgrade-guard",
            rules,
          },
        },
        results,
      },
    ],
  };
}
