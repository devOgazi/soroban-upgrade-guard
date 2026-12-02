import type {
  EnumSpec,
  StructSpec,
  UnionSpec,
  UpgradeDiffReport,
} from "./types.js";

const STORAGE_MIGRATION_RULES = new Set([
  "SUG_STRUCT_FIELD_ADDED",
  "SUG_STRUCT_FIELD_TYPE_CHANGED",
  "SUG_STRUCT_FIELD_REMOVED",
  "SUG_UNION_VARIANT_REMOVED",
  "SUG_ENUM_DISCRIMINANT_SHIFTED",
  "SUG_ENUM_DISCRIMINANT_REUSED",
]);

function qualifiedName(item: { name: string; lib?: string }): string {
  return item.lib ? `${item.lib}::${item.name}` : item.name;
}

function baseTypeSymbol(symbol: string): string {
  const dotIdx = symbol.indexOf(".");
  if (dotIdx !== -1) return symbol.slice(0, dotIdx);
  const dblColon = symbol.lastIndexOf("::");
  if (dblColon !== -1) return symbol.slice(0, dblColon);
  return symbol;
}

function renderLegacyStruct(st: StructSpec): string {
  const fields = st.fields
    .map((f) => `    pub ${f.name}: ${f.type},`)
    .join("\n");
  return `#[contracttype]\n#[derive(Clone, Debug)]\npub struct Legacy${st.name} {\n${fields}\n}`;
}

function renderLegacyEnum(en: EnumSpec): string {
  const cases = en.cases
    .map((c) => `    ${c.name} = ${c.value},`)
    .join("\n");
  return `#[contracttype]\n#[derive(Clone, Copy, Debug, Eq, PartialEq)]\n#[repr(u32)]\npub enum Legacy${en.name} {\n${cases}\n}`;
}

function renderLegacyUnion(un: UnionSpec): string {
  const cases = un.cases
    .map((c) =>
      c.kind === "void"
        ? `    ${c.name},`
        : `    ${c.name}(${c.types.join(", ")}),`
    )
    .join("\n");
  return `#[contracttype]\n#[derive(Clone, Debug)]\npub enum Legacy${un.name} {\n${cases}\n}`;
}

/**
 * Generate a Rust `soroban_sdk` storage migration stub from breaking storage findings.
 */
export function generateMigrationStub(report: UpgradeDiffReport): string {
  const migrationFindings = report.findings.filter((f) =>
    STORAGE_MIGRATION_RULES.has(f.ruleId)
  );

  if (migrationFindings.length === 0) {
    return [
      "// Soroban Upgrade Guard — Storage Migration Stub",
      `// Baseline:  ${report.fromLabel}`,
      `// Candidate: ${report.toLabel}`,
      "// Verdict:   No breaking storage layout migrations required.",
      "",
    ].join("\n");
  }

  const affectedTypes = new Set<string>();
  for (const f of migrationFindings) {
    affectedTypes.add(baseTypeSymbol(f.symbol));
  }

  const legacyStructs = report.fromSpec.structs.filter(
    (s) => affectedTypes.has(qualifiedName(s)) || affectedTypes.has(s.name)
  );
  const legacyEnums = report.fromSpec.enums.filter(
    (e) => affectedTypes.has(qualifiedName(e)) || affectedTypes.has(e.name)
  );
  const legacyUnions = report.fromSpec.unions.filter(
    (u) => affectedTypes.has(qualifiedName(u)) || affectedTypes.has(u.name)
  );

  const lines: string[] = [
    "// Soroban Upgrade Guard — Auto-generated Storage Migration Stub",
    `// Baseline:  ${report.fromLabel}`,
    `// Candidate: ${report.toLabel}`,
    "//",
    "// Review and invoke `migrate_v1_to_v2(&env)` once immediately after calling",
    "// `env.deployer().update_current_contract_wasm(...)`.",
    "",
    "#![allow(dead_code)]",
    "use soroban_sdk::{contracttype, Address, Bytes, BytesN, Env, Map, String, Symbol, Vec};",
    "",
  ];

  for (const st of legacyStructs) {
    lines.push(renderLegacyStruct(st), "");
  }
  for (const en of legacyEnums) {
    lines.push(renderLegacyEnum(en), "");
  }
  for (const un of legacyUnions) {
    lines.push(renderLegacyUnion(un), "");
  }

  lines.push("pub fn migrate_v1_to_v2(env: &Env) {");
  for (const f of migrationFindings) {
    lines.push(`    // TODO [${f.ruleId}] ${f.symbol}: ${f.title}`);
    lines.push(`    //   ${f.remediation}`);
  }
  lines.push("    let _ = env;");
  lines.push("}");
  lines.push("");

  return lines.join("\n");
}
