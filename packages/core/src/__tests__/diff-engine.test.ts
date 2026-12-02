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

  it("returns BLOCK when a new field is added to an existing struct", () => {
    const candidate: NormalizedContractSpec = {
      ...BASE_SPEC,
      sourceLabel: "v2-field-added.wasm",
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
    expect(report.verdict).toBe("BLOCK");
    expect(report.summary.breakingCount).toBe(1);
    expect(report.findings[0].ruleId).toBe("SUG_STRUCT_FIELD_ADDED");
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

  it("treats named struct field reordering as SAFE and tuple struct reordering as BLOCK", () => {
    const namedCandidate: NormalizedContractSpec = {
      ...BASE_SPEC,
      structs: [
        {
          name: "Config",
          doc: "",
          fields: [
            { name: "fee_bps", type: "u32" },
            { name: "admin", type: "Address" },
          ],
        },
      ],
    };
    const namedReport = diffContractSpecs(BASE_SPEC, namedCandidate);
    expect(namedReport.verdict).toBe("SAFE");
    expect(
      namedReport.findings.every((f) => f.ruleId === "SUG_STRUCT_FIELD_REORDERED")
    ).toBe(true);

    const tupleBase: NormalizedContractSpec = {
      ...BASE_SPEC,
      structs: [
        {
          name: "Pair",
          doc: "",
          fields: [
            { name: "0", type: "u32" },
            { name: "1", type: "Address" },
          ],
        },
      ],
    };
    const tupleCandidate: NormalizedContractSpec = {
      ...tupleBase,
      structs: [
        {
          name: "Pair",
          doc: "",
          fields: [
            { name: "1", type: "Address" },
            { name: "0", type: "u32" },
          ],
        },
      ],
    };
    const tupleReport = diffContractSpecs(tupleBase, tupleCandidate);
    expect(tupleReport.verdict).toBe("BLOCK");
    expect(
      tupleReport.findings.some((f) => f.ruleId === "SUG_TUPLE_STRUCT_REORDERED")
    ).toBe(true);
  });

  it("blocks reused enum discriminants and reused error codes", () => {
    const candidate: NormalizedContractSpec = {
      ...BASE_SPEC,
      enums: [
        {
          name: "Status",
          doc: "",
          cases: [
            { name: "Active", value: 0 },
            // Removed Completed=1, added Archived=1 (reused!)
            { name: "Archived", value: 1 },
          ],
        },
      ],
      errorEnums: [
        {
          name: "ContractError",
          doc: "",
          cases: [
            // Removed Unauthorized=1, added Forbidden=1 (reused!)
            { name: "Forbidden", value: 1 },
          ],
        },
      ],
    };

    const report = diffContractSpecs(BASE_SPEC, candidate);
    expect(report.verdict).toBe("BLOCK");
    expect(
      report.findings.some((f) => f.ruleId === "SUG_ENUM_DISCRIMINANT_REUSED")
    ).toBe(true);
    expect(
      report.findings.some((f) => f.ruleId === "SUG_ERROR_CODE_REUSED")
    ).toBe(true);
  });

  it("detects UDT kind changes and preserves lib namespaces", () => {
    const base: NormalizedContractSpec = {
      sourceLabel: "v1.wasm",
      functions: [],
      structs: [
        { name: "State", doc: "", lib: "mod_a", fields: [{ name: "a", type: "u32" }] },
        { name: "KindSwitch", doc: "", fields: [{ name: "x", type: "u32" }] },
      ],
      unions: [],
      enums: [{ name: "State", doc: "", lib: "mod_b", cases: [{ name: "Ok", value: 0 }] }],
      errorEnums: [],
    };
    const candidate: NormalizedContractSpec = {
      sourceLabel: "v2.wasm",
      functions: [],
      structs: [
        { name: "State", doc: "", lib: "mod_a", fields: [{ name: "a", type: "u32" }] },
      ],
      unions: [
        { name: "KindSwitch", doc: "", cases: [{ name: "X", kind: "tuple", types: ["u32"] }] },
      ],
      enums: [{ name: "State", doc: "", lib: "mod_b", cases: [{ name: "Ok", value: 0 }] }],
      errorEnums: [],
    };

    const report = diffContractSpecs(base, candidate);
    expect(report.verdict).toBe("BLOCK");
    expect(report.findings).toHaveLength(1);
    expect(report.findings[0].ruleId).toBe("SUG_UDT_KIND_CHANGED");
    expect(report.findings[0].symbol).toBe("KindSwitch");
  });

  it("handles __constructor, events, envMeta, and allowlist suppressions", () => {
    const base: NormalizedContractSpec = {
      ...BASE_SPEC,
      functions: [
        ...BASE_SPEC.functions,
        {
          name: "__constructor",
          doc: "",
          inputs: [{ name: "admin", type: "Address" }],
          outputs: [],
        },
      ],
      events: [
        {
          name: "Created",
          doc: "",
          prefixTopics: ["created"],
          params: [{ name: "id", type: "u64", location: "data" }],
          dataFormat: "single_value",
        },
      ],
      envMeta: { interfaceVersion: { protocol: 21, preRelease: 0 } },
    };

    const candidate: NormalizedContractSpec = {
      ...BASE_SPEC,
      functions: [
        ...BASE_SPEC.functions,
        {
          name: "__constructor",
          doc: "",
          inputs: [
            { name: "admin", type: "Address" },
            { name: "fee", type: "u32" },
          ],
          outputs: [],
        },
      ],
      events: [],
      envMeta: { interfaceVersion: { protocol: 22, preRelease: 0 } },
    };

    const report = diffContractSpecs(base, candidate);
    expect(report.verdict).toBe("WARN");
    expect(
      report.findings.map((f) => f.ruleId)
    ).toEqual(
      expect.arrayContaining([
        "SUG_CONSTRUCTOR_CHANGED",
        "SUG_EVENT_REMOVED",
        "SUG_ENV_META_PROTOCOL_CHANGED",
      ])
    );

    const suppressed = diffContractSpecs(base, candidate, {
      ignoreRules: ["SUG_CONSTRUCTOR_CHANGED", "SUG_ENV_META_PROTOCOL_CHANGED"],
      ignoreSymbols: ["Created"],
    });
    expect(suppressed.verdict).toBe("SAFE");
    expect(suppressed.findings).toHaveLength(0);
  });
});
