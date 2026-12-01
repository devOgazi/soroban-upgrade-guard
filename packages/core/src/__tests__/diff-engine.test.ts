import { describe, expect, it } from "vitest";
import { diffContractSpecs } from "../diff-engine.js";
import type { NormalizedContractSpec } from "../types.js";

const BASE_SPEC: NormalizedContractSpec = {
  sourceLabel: "v1.wasm",
  functions: [
    {
      name: "create_stream",
      doc: "",
      inputs: [
        { name: "employer", type: "Address" },
        { name: "amount", type: "i128" },
      ],
      outputs: ["u64"],
    },
  ],
  structs: [
    {
      name: "Config",
      doc: "",
      fields: [
        { name: "admin", type: "Address" },
        { name: "fee_bps", type: "u32" },
      ],
    },
  ],
  unions: [
    {
      name: "DataKey",
      doc: "",
      cases: [
        { name: "Config", kind: "void", types: [] },
        { name: "Agreement", kind: "tuple", types: ["u64"] },
      ],
    },
  ],
  enums: [
    {
      name: "Status",
      doc: "",
      cases: [
        { name: "Active", value: 0 },
        { name: "Completed", value: 1 },
      ],
    },
  ],
  errorEnums: [
    {
      name: "ContractError",
      doc: "",
      cases: [{ name: "Unauthorized", value: 1 }],
    },
  ],
};

describe("diff-engine", () => {
  it("returns SAFE for additive functions and appended variants", () => {
    const candidate: NormalizedContractSpec = {
      ...BASE_SPEC,
      sourceLabel: "v2-safe.wasm",
      functions: [
        ...BASE_SPEC.functions,
        { name: "get_version", doc: "", inputs: [], outputs: ["u32"] },
      ],
      unions: [
        {
          name: "DataKey",
          doc: "",
          cases: [
            ...BASE_SPEC.unions[0].cases,
            { name: "Paused", kind: "void", types: [] },
          ],
        },
      ],
    };

    const report = diffContractSpecs(BASE_SPEC, candidate);
    expect(report.verdict).toBe("SAFE");
    expect(report.summary.breakingCount).toBe(0);
    expect(report.summary.safeCount).toBe(2);
  });

  it("returns WARN when a new field is added to an existing struct", () => {
    const candidate: NormalizedContractSpec = {
      ...BASE_SPEC,
      sourceLabel: "v2-warn.wasm",
      structs: [
        {
          name: "Config",
          doc: "",
          fields: [
            ...BASE_SPEC.structs[0].fields,
            { name: "paused", type: "bool" },
          ],
        },
      ],
    };

    const report = diffContractSpecs(BASE_SPEC, candidate);
    expect(report.verdict).toBe("WARN");
    expect(report.summary.warningCount).toBe(1);
  });

  it("returns BLOCK on removed DataKey variant, shifted enum discriminant, or changed field type", () => {
    const candidate: NormalizedContractSpec = {
      ...BASE_SPEC,
      sourceLabel: "v2-breaking.wasm",
      structs: [
        {
          name: "Config",
          doc: "",
          fields: [
            { name: "admin", type: "Address" },
            { name: "fee_bps", type: "u64" }, // changed u32 -> u64
          ],
        },
      ],
      unions: [
        {
          name: "DataKey",
          doc: "",
          cases: [{ name: "Config", kind: "void", types: [] }], // removed Agreement
        },
      ],
      enums: [
        {
          name: "Status",
          doc: "",
          cases: [
            { name: "Active", value: 1 }, // shifted 0 -> 1
            { name: "Completed", value: 2 },
          ],
        },
      ],
    };

    const report = diffContractSpecs(BASE_SPEC, candidate);
    expect(report.verdict).toBe("BLOCK");
    expect(report.summary.breakingCount).toBeGreaterThanOrEqual(4);
  });
});
