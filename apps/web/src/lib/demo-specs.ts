import type { NormalizedContractSpec } from "@soroban-upgrade-guard/core";

export const DEMO_BASELINE_SPEC: NormalizedContractSpec = {
  sourceLabel: "payrail_escrow_v1.wasm",
  functions: [
    {
      name: "initialize",
      doc: "Initialize protocol config",
      inputs: [
        { name: "admin", type: "Address" },
        { name: "fee_collector", type: "Address" },
        { name: "fee_bps", type: "u32" },
      ],
      outputs: ["Result<(), PayRailError>"],
    },
    {
      name: "create_stream",
      doc: "Create a linear streaming payroll agreement",
      inputs: [
        { name: "employer", type: "Address" },
        { name: "recipient", type: "Address" },
        { name: "token", type: "Address" },
        { name: "total_amount", type: "i128" },
      ],
      outputs: ["Result<u64, PayRailError>"],
    },
    {
      name: "claim_stream",
      doc: "Claim accrued stream funds",
      inputs: [{ name: "agreement_id", type: "u64" }],
      outputs: ["Result<i128, PayRailError>"],
    },
  ],
  structs: [
    {
      name: "ProtocolConfig",
      doc: "",
      fields: [
        { name: "admin", type: "Address" },
        { name: "fee_collector", type: "Address" },
        { name: "fee_bps", type: "u32" },
      ],
    },
    {
      name: "Agreement",
      doc: "",
      fields: [
        { name: "id", type: "u64" },
        { name: "employer", type: "Address" },
        { name: "recipient", type: "Address" },
        { name: "total_amount", type: "i128" },
        { name: "claimed_amount", type: "i128" },
      ],
    },
  ],
  unions: [
    {
      name: "DataKey",
      doc: "",
      cases: [
        { name: "Config", kind: "void", types: [] },
        { name: "AgreementCount", kind: "void", types: [] },
        { name: "Agreement", kind: "tuple", types: ["u64"] },
      ],
    },
  ],
  enums: [
    {
      name: "AgreementStatus",
      doc: "",
      cases: [
        { name: "Active", value: 0 },
        { name: "Completed", value: 1 },
        { name: "Cancelled", value: 2 },
      ],
    },
  ],
  errorEnums: [
    {
      name: "PayRailError",
      doc: "",
      cases: [
        { name: "AlreadyInitialized", value: 1 },
        { name: "Unauthorized", value: 3 },
      ],
    },
  ],
};

export const DEMO_BREAKING_CANDIDATE: NormalizedContractSpec = {
  ...DEMO_BASELINE_SPEC,
  sourceLabel: "payrail_escrow_v2_breaking.wasm",
  functions: [
    DEMO_BASELINE_SPEC.functions[0],
    {
      name: "create_stream",
      doc: "Create a linear streaming payroll agreement",
      inputs: [
        { name: "employer", type: "Address" },
        { name: "recipient", type: "Address" },
        { name: "token", type: "Address" },
        { name: "total_amount", type: "u128" }, // i128 -> u128 breaking ABI
      ],
      outputs: ["Result<u64, PayRailError>"],
    },
    DEMO_BASELINE_SPEC.functions[2],
  ],
  structs: [
    {
      name: "ProtocolConfig",
      doc: "",
      fields: [
        { name: "admin", type: "Address" },
        { name: "fee_collector", type: "Address" },
        { name: "fee_bps", type: "u32" },
        { name: "paused", type: "bool" }, // warning: new field
      ],
    },
    DEMO_BASELINE_SPEC.structs[1],
  ],
  unions: [
    {
      name: "DataKey",
      doc: "",
      cases: [
        { name: "Config", kind: "void", types: [] },
        // Removed AgreementCount (breaking)
        { name: "Agreement", kind: "tuple", types: ["u64"] },
      ],
    },
  ],
  enums: [
    {
      name: "AgreementStatus",
      doc: "",
      cases: [
        { name: "Pending", value: 0 }, // inserted at 0 -> shifted Active & Completed!
        { name: "Active", value: 1 },
        { name: "Completed", value: 2 },
        { name: "Cancelled", value: 3 },
      ],
    },
  ],
};

export const DEMO_SAFE_CANDIDATE: NormalizedContractSpec = {
  ...DEMO_BASELINE_SPEC,
  sourceLabel: "payrail_escrow_v2_safe.wasm",
  functions: [
    ...DEMO_BASELINE_SPEC.functions,
    {
      name: "get_version",
      doc: "Return contract version",
      inputs: [],
      outputs: ["u32"],
    },
  ],
  unions: [
    {
      name: "DataKey",
      doc: "",
      cases: [
        ...DEMO_BASELINE_SPEC.unions[0].cases,
        { name: "Paused", kind: "void", types: [] },
      ],
    },
  ],
};
