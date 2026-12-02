import { describe, expect, it } from "vitest";
import { diffContractSpecs } from "../diff-engine.js";
import { formatMarkdownReport, formatSarifReport } from "../reporters.js";
import type { NormalizedContractSpec } from "../types.js";

const V1: NormalizedContractSpec = {
  sourceLabel: "v1.wasm",
  functions: [{ name: "ping", doc: "", inputs: [], outputs: ["u32"] }],
  structs: [],
  unions: [],
  enums: [],
  errorEnums: [],
};

const V2: NormalizedContractSpec = {
  sourceLabel: "testnet:CCBW65LH... (1234abcd...)",
  functions: [],
  structs: [],
  unions: [],
  enums: [],
  errorEnums: [],
};

describe("reporters", () => {
  it("renders Markdown PR comment with remediation and escaped cells", () => {
    const report = diffContractSpecs(V1, V2);
    const md = formatMarkdownReport(report);
    expect(md).toContain("🛑 BLOCK");
    expect(md).toContain("`SUG_FN_REMOVED`");
    expect(md).toContain("`ping`");
    expect(md).toContain("| Remediation |");
    expect(md).toContain("Keep \"ping\" as a backwards-compatible wrapper");
  });

  it("renders SARIF 2.1.0 report with stable ruleId, driver rules, and sanitized URI", () => {
    const report = diffContractSpecs(V1, V2);
    const sarif = formatSarifReport(report) as {
      version: string;
      runs: Array<{
        tool: {
          driver: {
            rules: Array<{ id: string; name: string }>;
          };
        };
        results: Array<{
          level: string;
          ruleId: string;
          locations: Array<{
            physicalLocation: { artifactLocation: { uri: string } };
          }>;
        }>;
      }>;
    };

    expect(sarif.version).toBe("2.1.0");
    expect(sarif.runs[0].results[0].level).toBe("error");
    expect(sarif.runs[0].results[0].ruleId).toBe("SUG_FN_REMOVED");
    expect(sarif.runs[0].tool.driver.rules).toHaveLength(1);
    expect(sarif.runs[0].tool.driver.rules[0].id).toBe("SUG_FN_REMOVED");
    expect(
      sarif.runs[0].results[0].locations[0].physicalLocation.artifactLocation.uri
    ).not.toMatch(/[:()\s]/);
  });
});
