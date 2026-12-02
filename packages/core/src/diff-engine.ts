import type {
  DiffFinding,
  NormalizedContractSpec,
  Severity,
  UpgradeDiffReport,
  Verdict,
} from "./types.js";

function computeVerdict(findings: DiffFinding[]): Verdict {
  if (findings.some((f) => f.severity === "breaking")) return "BLOCK";
  if (findings.some((f) => f.severity === "warning")) return "WARN";
  return "SAFE";
}

function indexByName<T extends { name: string }>(items: T[]): Map<string, T> {
  const map = new Map<string, T>();
  for (const item of items) {
    map.set(item.name, item);
  }
  return map;
}

/**
 * Compare two Soroban contract specifications (baseline -> candidate) for
 * storage layout compatibility, ABI stability, and error code consistency.
 */
export function diffContractSpecs(
  fromSpec: NormalizedContractSpec,
  toSpec: NormalizedContractSpec,
  labels?: { fromLabel?: string; toLabel?: string }
): UpgradeDiffReport {
  const findings: DiffFinding[] = [];
  let seq = 1;
  const pushFinding = (
    severity: Severity,
    category: DiffFinding["category"],
    symbol: string,
    title: string,
    detail: string,
    remediation: string
  ) => {
    findings.push({
      id: `SUG-${String(seq++).padStart(3, "0")}`,
      ruleId: "SUG_UNSPECIFIED",
      severity,
      category,
      symbol,
      title,
      detail,
      remediation,
    });
  };

  // 1. Exported Functions (ABI)
  const fromFns = indexByName(fromSpec.functions);
  const toFns = indexByName(toSpec.functions);

  for (const [name, oldFn] of fromFns) {
    const newFn = toFns.get(name);
    if (!newFn) {
      pushFinding(
        "breaking",
        "abi_function",
        name,
        `Exported function "${name}" removed`,
        `Clients and cross-contract callers invoking "${name}" will fail after upgrade.`,
        `Keep "${name}" as a backwards-compatible wrapper or deprecate across a major version.`
      );
      continue;
    }

    const oldSig = oldFn.inputs.map((i) => i.type).join(", ");
    const newSig = newFn.inputs.map((i) => i.type).join(", ");
    if (oldSig !== newSig) {
      pushFinding(
        "breaking",
        "abi_function",
        name,
        `Function "${name}" input signature changed`,
        `Old inputs: (${oldSig}) -> New inputs: (${newSig}).`,
        `Add a new v2 function instead of mutating "${name}" parameters.`
      );
    } else {
      oldFn.inputs.forEach((p, idx) => {
        if (newFn.inputs[idx] && p.name !== newFn.inputs[idx].name) {
          pushFinding(
            "warning",
            "abi_function",
            name,
            `Function "${name}" parameter renamed`,
            `Parameter #${idx + 1} renamed from "${p.name}" to "${newFn.inputs[idx].name}".`,
            `Verify generated client bindings and CLI invocations still match.`
          );
        }
      });
    }

    const oldOut = oldFn.outputs.join(", ");
    const newOut = newFn.outputs.join(", ");
    if (oldOut !== newOut) {
      pushFinding(
        "breaking",
        "abi_function",
        name,
        `Function "${name}" return type changed`,
        `Old return: (${oldOut}) -> New return: (${newOut}).`,
        `Preserve return type compatibility or expose a separate method.`
      );
    }
  }

  for (const [name] of toFns) {
    if (!fromFns.has(name)) {
      pushFinding(
        "safe",
        "abi_function",
        name,
        `New function "${name}" added`,
        `Additive ABI surface is backwards-compatible with existing callers.`,
        `No action required.`
      );
    }
  }

  // 2. Structs (#[contracttype] structs stored in ledger)
  const fromStructs = indexByName(fromSpec.structs);
  const toStructs = indexByName(toSpec.structs);

  for (const [name, oldSt] of fromStructs) {
    const newSt = toStructs.get(name);
    if (!newSt) {
      pushFinding(
        "breaking",
        "storage_struct",
        name,
        `ContractType struct "${name}" removed`,
        `Existing ledger entries serialized as "${name}" will fail to deserialize.`,
        `Keep "${name}" intact or run an explicit storage migration before removal.`
      );
      continue;
    }

    const oldFields = indexByName(oldSt.fields);
    const newFields = indexByName(newSt.fields);

    oldSt.fields.forEach((oldF, idx) => {
      const newF = newFields.get(oldF.name);
      if (!newF) {
        pushFinding(
          "breaking",
          "storage_struct",
          `${name}.${oldF.name}`,
          `Struct field "${name}.${oldF.name}" removed or renamed`,
          `Soroban ScVal map deserialization expects field "${oldF.name}" (${oldF.type}).`,
          `Restore field "${oldF.name}" or introduce a versioned struct (e.g. ${name}V2).`
        );
        return;
      }
      if (newF.type !== oldF.type) {
        pushFinding(
          "breaking",
          "storage_struct",
          `${name}.${oldF.name}`,
          `Struct field "${name}.${oldF.name}" type changed`,
          `Changed from ${oldF.type} to ${newF.type}.`,
          `Do not change field types in-place; create a new versioned storage key/struct.`
        );
      }
      const newIdx = newSt.fields.findIndex((f) => f.name === oldF.name);
      if (newIdx !== idx) {
        pushFinding(
          "warning",
          "storage_struct",
          `${name}.${oldF.name}`,
          `Struct field "${name}.${oldF.name}" reordered`,
          `Moved from field index ${idx} to ${newIdx}.`,
          `Ensure storage encoding uses map keys rather than tuple-encoded structs.`
        );
      }
    });

    for (const newF of newSt.fields) {
      if (!oldFields.has(newF.name)) {
        pushFinding(
          "warning",
          "storage_struct",
          `${name}.${newF.name}`,
          `New field "${name}.${newF.name}" added to existing struct`,
          `Deserializing previously stored "${name}" entries without "${newF.name}" (${newF.type}) will trap unless handled via migration.`,
          `Store new fields under a separate DataKey or versioned struct (${name}V2).`
        );
      }
    }
  }

  for (const [name] of toStructs) {
    if (!fromStructs.has(name)) {
      pushFinding(
        "safe",
        "storage_struct",
        name,
        `New struct "${name}" added`,
        `New ContractType struct does not conflict with existing stored entries.`,
        `No action required.`
      );
    }
  }

  // 3. Unions (#[contracttype] enums & DataKey)
  const fromUnions = indexByName(fromSpec.unions);
  const toUnions = indexByName(toSpec.unions);

  for (const [name, oldUn] of fromUnions) {
    const newUn = toUnions.get(name);
    if (!newUn) {
      pushFinding(
        "breaking",
        "storage_union",
        name,
        `Union / DataKey "${name}" removed`,
        `All ledger keys or values serialized with "${name}" become unreadable.`,
        `Retain "${name}" for backwards compatibility.`
      );
      continue;
    }

    const oldCases = indexByName(oldUn.cases);
    const newCases = indexByName(newUn.cases);

    for (const oldC of oldUn.cases) {
      const newC = newCases.get(oldC.name);
      if (!newC) {
        pushFinding(
          "breaking",
          "storage_union",
          `${name}::${oldC.name}`,
          `Union variant "${name}::${oldC.name}" removed or renamed`,
          `Stored keys or values using variant "${oldC.name}" will fail to decode.`,
          `Never remove or rename live DataKey / union variants.`
        );
        continue;
      }
      if (
        oldC.kind !== newC.kind ||
        oldC.types.join(",") !== newC.types.join(",")
      ) {
        pushFinding(
          "breaking",
          "storage_union",
          `${name}::${oldC.name}`,
          `Union variant "${name}::${oldC.name}" payload changed`,
          `Old: ${oldC.kind}(${oldC.types.join(", ")}) -> New: ${newC.kind}(${newC.types.join(", ")}).`,
          `Add a new variant (e.g. ${oldC.name}V2) instead of mutating existing payload types.`
        );
      }
    }

    for (const newC of newUn.cases) {
      if (!oldCases.has(newC.name)) {
        pushFinding(
          "safe",
          "storage_union",
          `${name}::${newC.name}`,
          `New union variant "${name}::${newC.name}" appended`,
          `Additive DataKey / union variant is safe for existing ledger entries.`,
          `No action required.`
        );
      }
    }
  }

  for (const [name] of toUnions) {
    if (!fromUnions.has(name)) {
      pushFinding(
        "safe",
        "storage_union",
        name,
        `New union "${name}" added`,
        `Additive union type does not affect existing storage.`,
        `No action required.`
      );
    }
  }

  // 4. C-like Enums (#[repr(u32)])
  const fromEnums = indexByName(fromSpec.enums);
  const toEnums = indexByName(toSpec.enums);

  for (const [name, oldEn] of fromEnums) {
    const newEn = toEnums.get(name);
    if (!newEn) {
      pushFinding(
        "breaking",
        "storage_enum",
        name,
        `Enum "${name}" removed`,
        `Stored discriminant values for "${name}" will fail to deserialize.`,
        `Keep "${name}" intact.`
      );
      continue;
    }

    const oldCases = indexByName(oldEn.cases);
    const newCases = indexByName(newEn.cases);

    for (const oldC of oldEn.cases) {
      const newC = newCases.get(oldC.name);
      if (!newC) {
        pushFinding(
          "breaking",
          "storage_enum",
          `${name}::${oldC.name}`,
          `Enum variant "${name}::${oldC.name}" removed`,
          `Existing entries with discriminant ${oldC.value} cannot decode.`,
          `Keep legacy variants even if deprecated.`
        );
      } else if (newC.value !== oldC.value) {
        pushFinding(
          "breaking",
          "storage_enum",
          `${name}::${oldC.name}`,
          `Enum discriminant "${name}::${oldC.name}" shifted`,
          `Discriminant changed from ${oldC.value} to ${newC.value} — will silently misinterpret stored state.`,
          `Pin explicit integer discriminants (= ${oldC.value}) and only append new variants.`
        );
      }
    }

    for (const newC of newEn.cases) {
      if (!oldCases.has(newC.name)) {
        pushFinding(
          "safe",
          "storage_enum",
          `${name}::${newC.name}`,
          `New enum variant "${name}::${newC.name}" (= ${newC.value}) added`,
          `Additive enum variant preserves existing discriminants.`,
          `No action required.`
        );
      }
    }
  }

  // 5. Error Enums (#[contracterror])
  const fromErrs = indexByName(fromSpec.errorEnums);
  const toErrs = indexByName(toSpec.errorEnums);

  for (const [name, oldErr] of fromErrs) {
    const newErr = toErrs.get(name);
    if (!newErr) {
      pushFinding(
        "warning",
        "error_enum",
        name,
        `Error enum "${name}" removed`,
        `Off-chain clients decoding contract error codes may lose error metadata.`,
        `Keep "${name}" exported for client compatibility.`
      );
      continue;
    }

    const newCases = indexByName(newErr.cases);
    for (const oldC of oldErr.cases) {
      const newC = newCases.get(oldC.name);
      if (!newC) {
        pushFinding(
          "warning",
          "error_enum",
          `${name}::${oldC.name}`,
          `Error code "${name}::${oldC.name}" (${oldC.value}) removed`,
          `Clients matching on error code ${oldC.value} may see undocumented codes.`,
          `Avoid reusing retired error code ${oldC.value}.`
        );
      } else if (newC.value !== oldC.value) {
        pushFinding(
          "breaking",
          "error_enum",
          `${name}::${oldC.name}`,
          `Error code "${name}::${oldC.name}" value changed`,
          `Changed from ${oldC.value} to ${newC.value}.`,
          `Keep error numeric codes stable across upgrades.`
        );
      }
    }
  }

  const breakingCount = findings.filter((f) => f.severity === "breaking").length;
  const warningCount = findings.filter((f) => f.severity === "warning").length;
  const safeCount = findings.filter((f) => f.severity === "safe").length;

  return {
    fromLabel: labels?.fromLabel ?? fromSpec.sourceLabel,
    toLabel: labels?.toLabel ?? toSpec.sourceLabel,
    verdict: computeVerdict(findings),
    summary: {
      breakingCount,
      warningCount,
      safeCount,
      totalFindings: findings.length,
    },
    findings,
    fromSpec,
    toSpec,
    generatedAt: new Date().toISOString(),
  };
}
