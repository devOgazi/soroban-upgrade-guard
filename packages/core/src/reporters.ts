import type { UpgradeDiffReport } from "./types.js";

const VERDICT_ICON: Record<UpgradeDiffReport["verdict"], string> = {
  SAFE: "✅ SAFE",
  WARN: "⚠️ WARN",
  BLOCK: "🛑 BLOCK",
};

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

  lines.push("| ID | Severity | Category | Symbol | Finding |");
  lines.push("|---|---|---|---|---|");
  for (const f of report.findings) {
    lines.push(
      `| \`${f.id}\` | **${f.severity.toUpperCase()}** | \`${f.category}\` | \`${f.symbol}\` | ${f.title} — ${f.detail} |`
    );
  }
  lines.push("");
  return lines.join("\n");
}

/**
 * Render an UpgradeDiffReport as a SARIF 2.1.0 log for GitHub Code Scanning.
 */
export function formatSarifReport(
  report: UpgradeDiffReport
): Record<string, unknown> {
  const results = report.findings
    .filter((f) => f.severity !== "safe")
    .map((f) => ({
      ruleId: f.id,
      level: f.severity === "breaking" ? "error" : "warning",
      message: {
        text: `${f.title}: ${f.detail} Remediation: ${f.remediation}`,
      },
      locations: [
        {
          physicalLocation: {
            artifactLocation: {
              uri: report.toLabel,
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
              "https://github.com/Pythagoras-x/soroban-upgrade-guard",
          },
        },
        results,
      },
    ],
  };
}
