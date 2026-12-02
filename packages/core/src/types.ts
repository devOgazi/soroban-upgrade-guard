export type NetworkPreset = "testnet" | "mainnet" | "futurenet" | "local";
export type Severity = "breaking" | "warning" | "safe";
export type Verdict = "SAFE" | "WARN" | "BLOCK";

export type FindingCategory =
  | "storage_struct"
  | "storage_union"
  | "storage_enum"
  | "abi_function"
  | "error_enum"
  | "contract_event"
  | "env_meta";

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
  lib?: string;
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
  lib?: string;
  cases: UnionCaseSpec[];
}

export interface EnumCaseSpec {
  name: string;
  value: number;
}

export interface EnumSpec {
  name: string;
  doc: string;
  lib?: string;
  cases: EnumCaseSpec[];
}

export interface ErrorEnumSpec {
  name: string;
  doc: string;
  lib?: string;
  cases: EnumCaseSpec[];
}

export interface EventParamSpec {
  name: string;
  type: string;
  location: "data" | "topic";
}

export interface EventSpec {
  name: string;
  doc: string;
  lib?: string;
  prefixTopics: string[];
  params: EventParamSpec[];
  dataFormat: string;
}

export interface EnvMetaSpec {
  interfaceVersion: {
    protocol: number;
    preRelease: number;
  };
}

export interface NormalizedContractSpec {
  sourceLabel: string;
  functions: FunctionSpec[];
  structs: StructSpec[];
  unions: UnionSpec[];
  enums: EnumSpec[];
  errorEnums: ErrorEnumSpec[];
  events?: EventSpec[];
  envMeta?: EnvMetaSpec;
}

export interface DiffFinding {
  id: string;
  ruleId: string;
  severity: Severity;
  category: FindingCategory;
  symbol: string;
  title: string;
  detail: string;
  remediation: string;
}

export interface UpgradeDiffOptions {
  fromLabel?: string;
  toLabel?: string;
  ignoreRules?: string[];
  ignoreSymbols?: string[];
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
