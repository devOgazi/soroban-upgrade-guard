import { describe, expect, it } from "vitest";
import { diffContractSpecs } from "../diff-engine.js";
import { generateMigrationStub } from "../migration-codegen.js";
import type { NormalizedContractSpec } from "../types.js";

const V1: NormalizedContractSpec = {
  sourceLabel: "v1.wasm",
  functions: [],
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
  unions: [],
  enums: [
    {
      name: "Status",
      doc: "",
      cases: [
        { name: "Active", value: 0 },
        { name: "Paused", value: 1 },
      ],
    },
  ],
  errorEnums: [],
};

describe("migration-codegen", () => {
  it("generates Legacy* Rust structs/enums and migrate_v1_to_v2 TODOs for breaking storage changes", () => {
    const v2: NormalizedContractSpec = {
      ...V1,
      sourceLabel: "v2.wasm",
      structs: [
        {
          name: "Config",
          doc: "",
          fields: [
            { name: "admin", type: "Address" },
            { name: "fee_bps", type: "u64" },
            { name: "paused", type: "bool" },
          ],
        },
      ],
      enums: [
        {
          name: "Status",
          doc: "",
          cases: [
            { name: "Pending", value: 0 },
            { name: "Active", value: 1 },
            { name: "Paused", value: 2 },
          ],
        },
      ],
    };

    const report = diffContractSpecs(V1, v2);
    const rust = generateMigrationStub(report);

    expect(rust).toContain("pub struct LegacyConfig");
    expect(rust).toContain("pub fee_bps: u32,");
    expect(rust).toContain("pub enum LegacyStatus");
    expect(rust).toContain("Active = 0,");
    expect(rust).toContain("pub fn migrate_v1_to_v2(env: &Env)");
    expect(rust).toContain("SUG_STRUCT_FIELD_ADDED");
    expect(rust).toContain("SUG_ENUM_DISCRIMINANT_SHIFTED");
  });

  it("returns a no-migration comment when there are no breaking storage changes", () => {
    const report = diffContractSpecs(V1, V1);
    const rust = generateMigrationStub(report);
    expect(rust).toContain("No breaking storage layout migrations required.");
    expect(rust).not.toContain("pub fn migrate_v1_to_v2");
  });
});
