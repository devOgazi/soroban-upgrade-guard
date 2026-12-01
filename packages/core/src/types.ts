export type NetworkPreset = "testnet" | "mainnet";
export type Severity = "breaking" | "warning" | "safe";
export type Verdict = "SAFE" | "WARN" | "BLOCK";

export type FindingCategory =
  | "storage_struct"
  | "storage_union"
  | "storage_enum"
  | "abi_function"
  | "error_enum";

export interface FunctionParamSpec {
  name: string;
  type: string;
}

export interface FunctionSpec {
  name: string;
  doc: string;
  inputs: FunctionParamSpec[];
  outputs: string[];
}

export interface StructFieldSpec {
  name: string;
  type: string;
}

export interface StructSpec {
  name: string;
  doc: string;
  fields: StructFieldSpec[];
}

export interface UnionCaseSpec {
  name: string;
  kind: "void" | "tuple";
  types: string[];
}

export interface UnionSpec {
  name: string;
  doc: string;
  cases: UnionCaseSpec[];
}

export interface EnumCaseSpec {
  name: string;
  value: number;
}

export interface EnumSpec {
  name: string;
  doc: string;
  cases: EnumCaseSpec[];
}

export interface ErrorEnumSpec {
  name: string;
  doc: string;
  cases: EnumCaseSpec[];
}

export interface NormalizedContractSpec {
  sourceLabel: string;
  functions: FunctionSpec[];
  structs: StructSpec[];
  unions: UnionSpec[];
  enums: EnumSpec[];
  errorEnums: ErrorEnumSpec[];
}

export interface DiffFinding {
  id: string;
  severity: Severity;
  category: FindingCategory;
  symbol: string;
  title: string;
  detail: string;
  remediation: string;
}

export interface UpgradeDiffSummary {
  breakingCount: number;
  warningCount: number;
  safeCount: number;
  totalFindings: number;
}

export interface UpgradeDiffReport {
  fromLabel: string;
  toLabel: string;
  verdict: Verdict;
  summary: UpgradeDiffSummary;
  findings: DiffFinding[];
  fromSpec: NormalizedContractSpec;
  toSpec: NormalizedContractSpec;
  generatedAt: string;
}
