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
  sourceLabel: "v2.wasm",
  functions: [],
  structs: [],
  unions: [],
  enums: [],
  errorEnums: [],
};

describe("reporters", () => {
  it("renders Markdown PR comment and SARIF 2.1.0 report", () => {
    const report = diffContractSpecs(V1, V2);
    const md = formatMarkdownReport(report);
    expect(md).toContain("🛑 BLOCK");
    expect(md).toContain("`ping`");

    const sarif = formatSarifReport(report) as {
      version: string;
      runs: Array<{ results: Array<{ level: string; ruleId: string }> }>;
    };
    expect(sarif.version).toBe("2.1.0");
    expect(sarif.runs[0].results[0].level).toBe("error");
    expect(sarif.runs[0].results[0].ruleId).toBe("SUG-001");
  });
});
