import type {
  DiffFinding,
  NormalizedContractSpec,
  Severity,
  UpgradeDiffOptions,
  UpgradeDiffReport,
  Verdict,
} from "./types.js";

export interface RuleMetadata {
  name: string;
  shortDescription: string;
  defaultLevel: "error" | "warning" | "note";
}

export const RULE_METADATA: Record<string, RuleMetadata> = {
  SUG_FN_REMOVED: {
    name: "ExportedFunctionRemoved",
    shortDescription: "Exported contract function was removed from ABI.",
    defaultLevel: "error",
  },
  SUG_FN_INPUT_CHANGED: {
    name: "FunctionInputSignatureChanged",
    shortDescription: "Exported function parameter types or arity changed.",
    defaultLevel: "error",
  },
  SUG_FN_PARAM_RENAMED: {
    name: "FunctionParameterRenamed",
    shortDescription: "Exported function parameter name changed.",
    defaultLevel: "warning",
  },
  SUG_FN_OUTPUT_CHANGED: {
    name: "FunctionReturnTypeChanged",
    shortDescription: "Exported function return type changed.",
    defaultLevel: "error",
  },
  SUG_FN_ADDED: {
    name: "ExportedFunctionAdded",
    shortDescription: "New exported function added to ABI.",
    defaultLevel: "note",
  },
  SUG_CONSTRUCTOR_CHANGED: {
    name: "ConstructorChanged",
    shortDescription:
      "Contract __constructor was added, removed, or modified (does not execute on WASM upgrade).",
    defaultLevel: "warning",
  },
  SUG_UDT_KIND_CHANGED: {
    name: "UdtKindChanged",
    shortDescription:
      "User-defined type changed kind (e.g. struct to union or enum).",
    defaultLevel: "error",
  },
  SUG_STRUCT_REMOVED: {
    name: "ContractTypeStructRemoved",
    shortDescription: "ContractType struct was removed.",
    defaultLevel: "error",
  },
  SUG_STRUCT_FIELD_REMOVED: {
    name: "StructFieldRemoved",
    shortDescription: "Field was removed or renamed on a stored struct.",
    defaultLevel: "error",
  },
  SUG_STRUCT_FIELD_TYPE_CHANGED: {
    name: "StructFieldTypeChanged",
    shortDescription: "Field type changed on a stored struct.",
    defaultLevel: "error",
  },
  SUG_STRUCT_FIELD_ADDED: {
    name: "StructFieldAdded",
    shortDescription:
      "New field added to existing struct (traps when deserializing legacy entries).",
    defaultLevel: "error",
  },
  SUG_STRUCT_FIELD_REORDERED: {
    name: "NamedStructFieldReordered",
    shortDescription:
      "Named struct fields reordered (safe for Soroban ScVal::Map serialization).",
    defaultLevel: "note",
  },
  SUG_TUPLE_STRUCT_REORDERED: {
    name: "TupleStructFieldReordered",
    shortDescription:
      "Tuple struct fields reordered (breaking for positional ScVal::Vec serialization).",
    defaultLevel: "error",
  },
  SUG_STRUCT_ADDED: {
    name: "ContractTypeStructAdded",
    shortDescription: "New ContractType struct added.",
    defaultLevel: "note",
  },
  SUG_UNION_REMOVED: {
    name: "ContractTypeUnionRemoved",
    shortDescription: "Union / DataKey type was removed.",
    defaultLevel: "error",
  },
  SUG_UNION_VARIANT_REMOVED: {
    name: "UnionVariantRemoved",
    shortDescription: "Union / DataKey variant was removed or renamed.",
    defaultLevel: "error",
  },
  SUG_UNION_VARIANT_PAYLOAD_CHANGED: {
    name: "UnionVariantPayloadChanged",
    shortDescription: "Union / DataKey variant payload kind or types changed.",
    defaultLevel: "error",
  },
  SUG_UNION_VARIANT_ADDED: {
    name: "UnionVariantAdded",
    shortDescription: "New union / DataKey variant appended.",
    defaultLevel: "note",
  },
  SUG_UNION_ADDED: {
    name: "ContractTypeUnionAdded",
    shortDescription: "New union / DataKey type added.",
    defaultLevel: "note",
  },
  SUG_ENUM_REMOVED: {
    name: "ContractTypeEnumRemoved",
    shortDescription: "C-like enum was removed.",
    defaultLevel: "error",
  },
  SUG_ENUM_VARIANT_REMOVED: {
    name: "EnumVariantRemoved",
    shortDescription: "Enum variant was removed.",
    defaultLevel: "error",
  },
  SUG_ENUM_DISCRIMINANT_SHIFTED: {
    name: "EnumDiscriminantShifted",
    shortDescription: "Enum variant integer discriminant changed.",
    defaultLevel: "error",
  },
  SUG_ENUM_DISCRIMINANT_REUSED: {
    name: "EnumDiscriminantReused",
    shortDescription:
      "New enum variant reuses a discriminant value from a removed variant.",
    defaultLevel: "error",
  },
  SUG_ENUM_VARIANT_ADDED: {
    name: "EnumVariantAdded",
    shortDescription: "New enum variant appended with unused discriminant.",
    defaultLevel: "note",
  },
  SUG_ENUM_ADDED: {
    name: "ContractTypeEnumAdded",
    shortDescription: "New C-like enum added.",
    defaultLevel: "note",
  },
  SUG_ERROR_ENUM_REMOVED: {
    name: "ErrorEnumRemoved",
    shortDescription: "ContractError enum was removed.",
    defaultLevel: "warning",
  },
  SUG_ERROR_CODE_REMOVED: {
    name: "ErrorCodeRemoved",
    shortDescription: "ContractError variant was removed.",
    defaultLevel: "warning",
  },
  SUG_ERROR_CODE_CHANGED: {
    name: "ErrorCodeChanged",
    shortDescription: "ContractError numeric code changed.",
    defaultLevel: "error",
  },
  SUG_ERROR_CODE_REUSED: {
    name: "ErrorCodeReused",
    shortDescription:
      "New ContractError variant reuses a retired numeric error code.",
    defaultLevel: "error",
  },
  SUG_ERROR_CODE_ADDED: {
    name: "ErrorCodeAdded",
    shortDescription: "New ContractError variant added.",
    defaultLevel: "note",
  },
  SUG_ERROR_ENUM_ADDED: {
    name: "ErrorEnumAdded",
    shortDescription: "New ContractError enum added.",
    defaultLevel: "note",
  },
  SUG_EVENT_REMOVED: {
    name: "ContractEventRemoved",
    shortDescription: "Contract event spec was removed.",
    defaultLevel: "warning",
  },
  SUG_EVENT_CHANGED: {
    name: "ContractEventChanged",
    shortDescription: "Contract event topics, parameters, or format changed.",
    defaultLevel: "warning",
  },
  SUG_EVENT_ADDED: {
    name: "ContractEventAdded",
    shortDescription: "New contract event spec added.",
    defaultLevel: "note",
  },
  SUG_ENV_META_PROTOCOL_CHANGED: {
    name: "EnvMetaProtocolChanged",
    shortDescription: "Soroban SDK target protocol/interface version changed.",
    defaultLevel: "warning",
  },
};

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

function qualifiedName(item: { name: string; lib?: string }): string {
  return item.lib ? `${item.lib}::${item.name}` : item.name;
}

function indexByQualifiedName<T extends { name: string; lib?: string }>(
  items: T[]
): Map<string, T> {
  const map = new Map<string, T>();
  for (const item of items) {
    map.set(qualifiedName(item), item);
  }
  return map;
}

function isTupleStruct(fields: Array<{ name: string }>): boolean {
  return (
    fields.length > 0 && fields.every((f, idx) => f.name === String(idx))
  );
}

/**
 * Compare two Soroban contract specifications (baseline -> candidate) for
 * storage layout compatibility, ABI stability, and error code consistency.
 */
export function diffContractSpecs(
  fromSpec: NormalizedContractSpec,
  toSpec: NormalizedContractSpec,
  options?: UpgradeDiffOptions
): UpgradeDiffReport {
  const rawFindings: Array<Omit<DiffFinding, "id">> = [];
  const pushFinding = (
    ruleId: string,
    severity: Severity,
    category: DiffFinding["category"],
    symbol: string,
    title: string,
    detail: string,
    remediation: string
  ) => {
    rawFindings.push({
      ruleId,
      severity,
      category,
      symbol,
      title,
      detail,
      remediation,
    });
  };

  // 1. Exported Functions (ABI) & __constructor
  const fromFns = indexByName(fromSpec.functions);
  const toFns = indexByName(toSpec.functions);

  for (const [name, oldFn] of fromFns) {
    const newFn = toFns.get(name);
    if (name === "__constructor") {
      if (!newFn) {
        pushFinding(
          "SUG_CONSTRUCTOR_CHANGED",
          "warning",
          "abi_function",
          name,
          `Contract "__constructor" removed`,
          `Upgrading an existing contract via update_current_contract_wasm does not re-run __constructor, but fresh deployments will no longer invoke it.`,
          `Verify deployment scripts and factories do not pass constructor arguments.`
        );
      } else {
        const oldSig = oldFn.inputs.map((i) => i.type).join(", ");
        const newSig = newFn.inputs.map((i) => i.type).join(", ");
        const oldOut = oldFn.outputs.join(", ");
        const newOut = newFn.outputs.join(", ");
        if (oldSig !== newSig || oldOut !== newOut) {
          pushFinding(
            "SUG_CONSTRUCTOR_CHANGED",
            "warning",
            "abi_function",
            name,
            `Contract "__constructor" signature changed`,
            `Old: (${oldSig}) -> (${oldOut}); New: (${newSig}) -> (${newOut}). Existing upgraded instances will not re-run __constructor.`,
            `Ensure upgraded state is already initialized or provide a migration/setter method.`
          );
        }
      }
      continue;
    }

    if (!newFn) {
      pushFinding(
        "SUG_FN_REMOVED",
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
        "SUG_FN_INPUT_CHANGED",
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
            "SUG_FN_PARAM_RENAMED",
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
        "SUG_FN_OUTPUT_CHANGED",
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
      if (name === "__constructor") {
        pushFinding(
          "SUG_CONSTRUCTOR_CHANGED",
          "warning",
          "abi_function",
          name,
          `Contract "__constructor" added`,
          `Adding a __constructor will not execute during update_current_contract_wasm on already-deployed contracts.`,
          `Do not rely on __constructor to initialize storage for upgraded instances.`
        );
      } else {
        pushFinding(
          "SUG_FN_ADDED",
          "safe",
          "abi_function",
          name,
          `New function "${name}" added`,
          `Additive ABI surface is backwards-compatible with existing callers.`,
          `No action required.`
        );
      }
    }
  }

  // Track UDT kinds across modules to catch kind changes (e.g., struct -> union)
  const fromUdtKind = new Map<
    string,
    { kind: "struct" | "union" | "enum" | "error_enum"; category: DiffFinding["category"] }
  >();
  for (const s of fromSpec.structs) {
    fromUdtKind.set(qualifiedName(s), { kind: "struct", category: "storage_struct" });
  }
  for (const u of fromSpec.unions) {
    fromUdtKind.set(qualifiedName(u), { kind: "union", category: "storage_union" });
  }
  for (const e of fromSpec.enums) {
    fromUdtKind.set(qualifiedName(e), { kind: "enum", category: "storage_enum" });
  }
  for (const er of fromSpec.errorEnums) {
    fromUdtKind.set(qualifiedName(er), { kind: "error_enum", category: "error_enum" });
  }

  const toUdtKind = new Map<
    string,
    { kind: "struct" | "union" | "enum" | "error_enum"; category: DiffFinding["category"] }
  >();
  for (const s of toSpec.structs) {
    toUdtKind.set(qualifiedName(s), { kind: "struct", category: "storage_struct" });
  }
  for (const u of toSpec.unions) {
    toUdtKind.set(qualifiedName(u), { kind: "union", category: "storage_union" });
  }
  for (const e of toSpec.enums) {
    toUdtKind.set(qualifiedName(e), { kind: "enum", category: "storage_enum" });
  }
  for (const er of toSpec.errorEnums) {
    toUdtKind.set(qualifiedName(er), { kind: "error_enum", category: "error_enum" });
  }

  const kindChangedKeys = new Set<string>();
  for (const [qName, oldInfo] of fromUdtKind) {
    const newInfo = toUdtKind.get(qName);
    if (newInfo && newInfo.kind !== oldInfo.kind) {
      kindChangedKeys.add(qName);
      pushFinding(
        "SUG_UDT_KIND_CHANGED",
        "breaking",
        oldInfo.category,
        qName,
        `ContractType "${qName}" changed kind (${oldInfo.kind} -> ${newInfo.kind})`,
        `Existing ledger entries serialized as ${oldInfo.kind} "${qName}" cannot deserialize as ${newInfo.kind}.`,
        `Introduce a new versioned type (e.g. ${qName}V2) instead of changing "${qName}" kind.`
      );
    }
  }

  // 2. Structs (#[contracttype] structs stored in ledger)
  const fromStructs = indexByQualifiedName(fromSpec.structs);
  const toStructs = indexByQualifiedName(toSpec.structs);

  for (const [qName, oldSt] of fromStructs) {
    if (kindChangedKeys.has(qName)) continue;
    const newSt = toStructs.get(qName);
    if (!newSt) {
      pushFinding(
        "SUG_STRUCT_REMOVED",
        "breaking",
        "storage_struct",
        qName,
        `ContractType struct "${qName}" removed`,
        `Existing ledger entries serialized as "${qName}" will fail to deserialize.`,
        `Keep "${qName}" intact or run an explicit storage migration before removal.`
      );
      continue;
    }

    const oldFields = indexByName(oldSt.fields);
    const newFields = indexByName(newSt.fields);
    const tupleMode = isTupleStruct(oldSt.fields) || isTupleStruct(newSt.fields);

    oldSt.fields.forEach((oldF, idx) => {
      const newF = newFields.get(oldF.name);
      if (!newF) {
        pushFinding(
          "SUG_STRUCT_FIELD_REMOVED",
          "breaking",
          "storage_struct",
          `${qName}.${oldF.name}`,
          `Struct field "${qName}.${oldF.name}" removed or renamed`,
          `Soroban ScVal deserialization expects field "${oldF.name}" (${oldF.type}).`,
          `Restore field "${oldF.name}" or introduce a versioned struct (e.g. ${qName}V2).`
        );
        return;
      }
      if (newF.type !== oldF.type) {
        pushFinding(
          "SUG_STRUCT_FIELD_TYPE_CHANGED",
          "breaking",
          "storage_struct",
          `${qName}.${oldF.name}`,
          `Struct field "${qName}.${oldF.name}" type changed`,
          `Changed from ${oldF.type} to ${newF.type}.`,
          `Do not change field types in-place; create a new versioned storage key/struct.`
        );
      }
      const newIdx = newSt.fields.findIndex((f) => f.name === oldF.name);
      if (newIdx !== idx) {
        if (tupleMode) {
          pushFinding(
            "SUG_TUPLE_STRUCT_REORDERED",
            "breaking",
            "storage_struct",
            `${qName}.${oldF.name}`,
            `Tuple struct field "${qName}.${oldF.name}" reordered`,
            `Tuple structs serialize positionally as ScVal::Vec; field moved from index ${idx} to ${newIdx}.`,
            `Preserve tuple element order or introduce a new versioned tuple struct.`
          );
        } else {
          pushFinding(
            "SUG_STRUCT_FIELD_REORDERED",
            "safe",
            "storage_struct",
            `${qName}.${oldF.name}`,
            `Named struct field "${qName}.${oldF.name}" reordered`,
            `Moved from field index ${idx} to ${newIdx}. Soroban encodes named structs as key-sorted ScVal::Map, so field order is backwards-compatible.`,
            `No action required.`
          );
        }
      }
    });

    for (const newF of newSt.fields) {
      if (!oldFields.has(newF.name)) {
        pushFinding(
          "SUG_STRUCT_FIELD_ADDED",
          "breaking",
          "storage_struct",
          `${qName}.${newF.name}`,
          `New field "${qName}.${newF.name}" added to existing struct`,
          `Deserializing previously stored "${qName}" entries without "${newF.name}" (${newF.type}) will trap in soroban-sdk unless migrated.`,
          `Store new fields under a separate DataKey or versioned struct (${qName}V2), or migrate existing entries.`
        );
      }
    }
  }

  for (const [qName] of toStructs) {
    if (!fromStructs.has(qName) && !kindChangedKeys.has(qName)) {
      pushFinding(
        "SUG_STRUCT_ADDED",
        "safe",
        "storage_struct",
        qName,
        `New struct "${qName}" added`,
        `New ContractType struct does not conflict with existing stored entries.`,
        `No action required.`
      );
    }
  }

  // 3. Unions (#[contracttype] enums & DataKey)
  const fromUnions = indexByQualifiedName(fromSpec.unions);
  const toUnions = indexByQualifiedName(toSpec.unions);

  for (const [qName, oldUn] of fromUnions) {
    if (kindChangedKeys.has(qName)) continue;
    const newUn = toUnions.get(qName);
    if (!newUn) {
      pushFinding(
        "SUG_UNION_REMOVED",
        "breaking",
        "storage_union",
        qName,
        `Union / DataKey "${qName}" removed`,
        `All ledger keys or values serialized with "${qName}" become unreadable.`,
        `Retain "${qName}" for backwards compatibility.`
      );
      continue;
    }

    const oldCases = indexByName(oldUn.cases);
    const newCases = indexByName(newUn.cases);

    for (const oldC of oldUn.cases) {
      const newC = newCases.get(oldC.name);
      if (!newC) {
        pushFinding(
          "SUG_UNION_VARIANT_REMOVED",
          "breaking",
          "storage_union",
          `${qName}::${oldC.name}`,
          `Union variant "${qName}::${oldC.name}" removed or renamed`,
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
          "SUG_UNION_VARIANT_PAYLOAD_CHANGED",
          "breaking",
          "storage_union",
          `${qName}::${oldC.name}`,
          `Union variant "${qName}::${oldC.name}" payload changed`,
          `Old: ${oldC.kind}(${oldC.types.join(", ")}) -> New: ${newC.kind}(${newC.types.join(", ")}).`,
          `Add a new variant (e.g. ${oldC.name}V2) instead of mutating existing payload types.`
        );
      }
    }

    for (const newC of newUn.cases) {
      if (!oldCases.has(newC.name)) {
        pushFinding(
          "SUG_UNION_VARIANT_ADDED",
          "safe",
          "storage_union",
          `${qName}::${newC.name}`,
          `New union variant "${qName}::${newC.name}" appended`,
          `Additive DataKey / union variant is safe for existing ledger entries.`,
          `No action required.`
        );
      }
    }
  }

  for (const [qName] of toUnions) {
    if (!fromUnions.has(qName) && !kindChangedKeys.has(qName)) {
      pushFinding(
        "SUG_UNION_ADDED",
        "safe",
        "storage_union",
        qName,
        `New union "${qName}" added`,
        `Additive union type does not affect existing storage.`,
        `No action required.`
      );
    }
  }

  // 4. C-like Enums (#[repr(u32)])
  const fromEnums = indexByQualifiedName(fromSpec.enums);
  const toEnums = indexByQualifiedName(toSpec.enums);

  for (const [qName, oldEn] of fromEnums) {
    if (kindChangedKeys.has(qName)) continue;
    const newEn = toEnums.get(qName);
    if (!newEn) {
      pushFinding(
        "SUG_ENUM_REMOVED",
        "breaking",
        "storage_enum",
        qName,
        `Enum "${qName}" removed`,
        `Stored discriminant values for "${qName}" will fail to deserialize.`,
        `Keep "${qName}" intact.`
      );
      continue;
    }

    const oldCases = indexByName(oldEn.cases);
    const newCases = indexByName(newEn.cases);
    const oldByValue = new Map<number, string>(
      oldEn.cases.map((c) => [c.value, c.name])
    );

    for (const oldC of oldEn.cases) {
      const newC = newCases.get(oldC.name);
      if (!newC) {
        pushFinding(
          "SUG_ENUM_VARIANT_REMOVED",
          "breaking",
          "storage_enum",
          `${qName}::${oldC.name}`,
          `Enum variant "${qName}::${oldC.name}" removed`,
          `Existing entries with discriminant ${oldC.value} cannot decode.`,
          `Keep legacy variants even if deprecated.`
        );
      } else if (newC.value !== oldC.value) {
        pushFinding(
          "SUG_ENUM_DISCRIMINANT_SHIFTED",
          "breaking",
          "storage_enum",
          `${qName}::${oldC.name}`,
          `Enum discriminant "${qName}::${oldC.name}" shifted`,
          `Discriminant changed from ${oldC.value} to ${newC.value} — will silently misinterpret stored state.`,
          `Pin explicit integer discriminants (= ${oldC.value}) and only append new variants.`
        );
      }
    }

    for (const newC of newEn.cases) {
      if (!oldCases.has(newC.name)) {
        const previousName = oldByValue.get(newC.value);
        if (previousName !== undefined && previousName !== newC.name) {
          pushFinding(
            "SUG_ENUM_DISCRIMINANT_REUSED",
            "breaking",
            "storage_enum",
            `${qName}::${newC.name}`,
            `Enum variant "${qName}::${newC.name}" reuses discriminant ${newC.value}`,
            `Discriminant ${newC.value} was previously assigned to "${previousName}" — stored entries will be silently misinterpreted as "${newC.name}".`,
            `Assign a fresh unused discriminant integer for "${newC.name}".`
          );
        } else {
          pushFinding(
            "SUG_ENUM_VARIANT_ADDED",
            "safe",
            "storage_enum",
            `${qName}::${newC.name}`,
            `New enum variant "${qName}::${newC.name}" (= ${newC.value}) added`,
            `Additive enum variant preserves existing discriminants.`,
            `No action required.`
          );
        }
      }
    }
  }

  for (const [qName] of toEnums) {
    if (!fromEnums.has(qName) && !kindChangedKeys.has(qName)) {
      pushFinding(
        "SUG_ENUM_ADDED",
        "safe",
        "storage_enum",
        qName,
        `New enum "${qName}" added`,
        `Additive enum type does not conflict with existing storage.`,
        `No action required.`
      );
    }
  }

  // 5. Error Enums (#[contracterror])
  const fromErrs = indexByQualifiedName(fromSpec.errorEnums);
  const toErrs = indexByQualifiedName(toSpec.errorEnums);

  for (const [qName, oldErr] of fromErrs) {
    if (kindChangedKeys.has(qName)) continue;
    const newErr = toErrs.get(qName);
    if (!newErr) {
      pushFinding(
        "SUG_ERROR_ENUM_REMOVED",
        "warning",
        "error_enum",
        qName,
        `Error enum "${qName}" removed`,
        `Off-chain clients decoding contract error codes may lose error metadata.`,
        `Keep "${qName}" exported for client compatibility.`
      );
      continue;
    }

    const oldCases = indexByName(oldErr.cases);
    const newCases = indexByName(newErr.cases);
    const oldByCode = new Map<number, string>(
      oldErr.cases.map((c) => [c.value, c.name])
    );

    for (const oldC of oldErr.cases) {
      const newC = newCases.get(oldC.name);
      if (!newC) {
        pushFinding(
          "SUG_ERROR_CODE_REMOVED",
          "warning",
          "error_enum",
          `${qName}::${oldC.name}`,
          `Error code "${qName}::${oldC.name}" (${oldC.value}) removed`,
          `Clients matching on error code ${oldC.value} may see undocumented codes.`,
          `Avoid reusing retired error code ${oldC.value}.`
        );
      } else if (newC.value !== oldC.value) {
        pushFinding(
          "SUG_ERROR_CODE_CHANGED",
          "breaking",
          "error_enum",
          `${qName}::${oldC.name}`,
          `Error code "${qName}::${oldC.name}" value changed`,
          `Changed from ${oldC.value} to ${newC.value}.`,
          `Keep error numeric codes stable across upgrades.`
        );
      }
    }

    for (const newC of newErr.cases) {
      if (!oldCases.has(newC.name)) {
        const previousName = oldByCode.get(newC.value);
        if (previousName !== undefined && previousName !== newC.name) {
          pushFinding(
            "SUG_ERROR_CODE_REUSED",
            "breaking",
            "error_enum",
            `${qName}::${newC.name}`,
            `Error variant "${qName}::${newC.name}" reuses code ${newC.value}`,
            `Error code ${newC.value} was previously assigned to "${previousName}".`,
            `Assign an unused numeric error code for "${newC.name}".`
          );
        } else {
          pushFinding(
            "SUG_ERROR_CODE_ADDED",
            "safe",
            "error_enum",
            `${qName}::${newC.name}`,
            `New error code "${qName}::${newC.name}" (= ${newC.value}) added`,
            `Additive error code does not conflict with existing error mappings.`,
            `No action required.`
          );
        }
      }
    }
  }

  for (const [qName] of toErrs) {
    if (!fromErrs.has(qName) && !kindChangedKeys.has(qName)) {
      pushFinding(
        "SUG_ERROR_ENUM_ADDED",
        "safe",
        "error_enum",
        qName,
        `New error enum "${qName}" added`,
        `Additive error enum does not affect existing error codes.`,
        `No action required.`
      );
    }
  }

  // 6. Contract Events (#[contractevent])
  const fromEvents = indexByQualifiedName(fromSpec.events ?? []);
  const toEvents = indexByQualifiedName(toSpec.events ?? []);

  for (const [qName, oldEv] of fromEvents) {
    const newEv = toEvents.get(qName);
    if (!newEv) {
      pushFinding(
        "SUG_EVENT_REMOVED",
        "warning",
        "contract_event",
        qName,
        `Contract event "${qName}" removed`,
        `Off-chain indexers subscribing to "${qName}" events will stop receiving them.`,
        `Confirm downstream indexers no longer depend on "${qName}".`
      );
      continue;
    }

    const oldShape = JSON.stringify({
      prefixTopics: oldEv.prefixTopics,
      params: oldEv.params,
      dataFormat: oldEv.dataFormat,
    });
    const newShape = JSON.stringify({
      prefixTopics: newEv.prefixTopics,
      params: newEv.params,
      dataFormat: newEv.dataFormat,
    });
    if (oldShape !== newShape) {
      pushFinding(
        "SUG_EVENT_CHANGED",
        "warning",
        "contract_event",
        qName,
        `Contract event "${qName}" schema changed`,
        `Event topics, parameters, or dataFormat changed between baseline and candidate.`,
        `Update off-chain indexers and event parsers to handle the new "${qName}" payload.`
      );
    }
  }

  for (const [qName] of toEvents) {
    if (!fromEvents.has(qName)) {
      pushFinding(
        "SUG_EVENT_ADDED",
        "safe",
        "contract_event",
        qName,
        `New contract event "${qName}" added`,
        `Additive contract event does not affect existing event consumers.`,
        `No action required.`
      );
    }
  }

  // 7. Environment Meta (protocol version)
  if (fromSpec.envMeta && toSpec.envMeta) {
    const oldVer = fromSpec.envMeta.interfaceVersion;
    const newVer = toSpec.envMeta.interfaceVersion;
    if (
      oldVer.protocol !== newVer.protocol ||
      oldVer.preRelease !== newVer.preRelease
    ) {
      pushFinding(
        "SUG_ENV_META_PROTOCOL_CHANGED",
        "warning",
        "env_meta",
        "contractenvmetav0",
        `Soroban target protocol version changed`,
        `Interface version changed from protocol ${oldVer.protocol}.${oldVer.preRelease} to ${newVer.protocol}.${newVer.preRelease}.`,
        `Verify the target Stellar network supports protocol ${newVer.protocol} before upgrading.`
      );
    }
  }

  // Apply allowlist / suppressions
  const ignoreRules = new Set(options?.ignoreRules ?? []);
  const ignoreSymbols = new Set(options?.ignoreSymbols ?? []);

  const findings: DiffFinding[] = [];
  let seq = 1;
  for (const item of rawFindings) {
    const tempId = `SUG-${String(seq).padStart(3, "0")}`;
    if (
      ignoreRules.has(item.ruleId) ||
      ignoreRules.has(tempId) ||
      ignoreSymbols.has(item.symbol)
    ) {
      seq++;
      continue;
    }
    findings.push({
      id: `SUG-${String(findings.length + 1).padStart(3, "0")}`,
      ...item,
    });
    seq++;
  }

  const breakingCount = findings.filter((f) => f.severity === "breaking").length;
  const warningCount = findings.filter((f) => f.severity === "warning").length;
  const safeCount = findings.filter((f) => f.severity === "safe").length;

  return {
    fromLabel: options?.fromLabel ?? fromSpec.sourceLabel,
    toLabel: options?.toLabel ?? toSpec.sourceLabel,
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
