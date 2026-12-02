import { Reader } from "@stellar/js-xdr";
import { xdr } from "@stellar/stellar-sdk";
import type {
  EnvMetaSpec,
  EnumSpec,
  ErrorEnumSpec,
  EventSpec,
  FunctionSpec,
  NormalizedContractSpec,
  StructSpec,
  UnionCaseSpec,
  UnionSpec,
} from "./types.js";

const WASM_MAGIC = [0x00, 0x61, 0x73, 0x6d]; // \0asm
const WASM_VERSION_1 = [0x01, 0x00, 0x00, 0x00];

function readVarUint(bytes: Uint8Array, offset: number): { value: number; next: number } {
  let result = 0;
  let shift = 0;
  let pos = offset;
  while (pos < bytes.length) {
    const byte = bytes[pos++];
    result |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) {
      return { value: result >>> 0, next: pos };
    }
    shift += 7;
    if (shift > 35) {
      throw new Error("Invalid LEB128 varuint in WASM binary");
    }
  }
  throw new Error("Unexpected EOF while reading LEB128 varuint");
}

function concatUint8Arrays(a: Uint8Array, b: Uint8Array): Uint8Array {
  const merged = new Uint8Array(a.length + b.length);
  merged.set(a, 0);
  merged.set(b, a.length);
  return merged;
}

/**
 * Extract all custom sections (sectionId = 0) from a compiled WASM binary.
 * Multiple custom sections with the same name are concatenated in order.
 */
export function extractWasmCustomSections(
  wasmBytes: Uint8Array
): Map<string, Uint8Array> {
  if (
    wasmBytes.length < 8 ||
    wasmBytes[0] !== WASM_MAGIC[0] ||
    wasmBytes[1] !== WASM_MAGIC[1] ||
    wasmBytes[2] !== WASM_MAGIC[2] ||
    wasmBytes[3] !== WASM_MAGIC[3]
  ) {
    throw new Error("Invalid WASM binary: missing \\0asm magic header");
  }

  if (
    wasmBytes[4] !== WASM_VERSION_1[0] ||
    wasmBytes[5] !== WASM_VERSION_1[1] ||
    wasmBytes[6] !== WASM_VERSION_1[2] ||
    wasmBytes[7] !== WASM_VERSION_1[3]
  ) {
    throw new Error("Unsupported WASM binary version: expected version 1");
  }

  const decoder = new TextDecoder();
  const sections = new Map<string, Uint8Array>();
  let pos = 8; // skip 4-byte magic + 4-byte version

  while (pos < wasmBytes.length) {
    const sectionId = wasmBytes[pos++];
    const lenRes = readVarUint(wasmBytes, pos);
    pos = lenRes.next;
    const sectionEnd = pos + lenRes.value;
    if (sectionEnd > wasmBytes.length) {
      throw new Error("Corrupt WASM section length exceeds binary size");
    }

    if (sectionId === 0) {
      const nameLenRes = readVarUint(wasmBytes, pos);
      const nameStart = nameLenRes.next;
      const nameEnd = nameStart + nameLenRes.value;
      if (nameEnd > sectionEnd) {
        throw new Error("Corrupt WASM custom section name");
      }
      const name = decoder.decode(wasmBytes.subarray(nameStart, nameEnd));
      const payload = wasmBytes.subarray(nameEnd, sectionEnd);
      const existing = sections.get(name);
      sections.set(name, existing ? concatUint8Arrays(existing, payload) : payload);
    }

    pos = sectionEnd;
  }

  return sections;
}

const PRIMITIVE_LABELS: Record<string, string> = {
  scSpecTypeVal: "Val",
  scSpecTypeBool: "bool",
  scSpecTypeVoid: "()",
  scSpecTypeError: "Error",
  scSpecTypeU32: "u32",
  scSpecTypeI32: "i32",
  scSpecTypeU64: "u64",
  scSpecTypeI64: "i64",
  scSpecTypeTimepoint: "Timepoint",
  scSpecTypeDuration: "Duration",
  scSpecTypeU128: "u128",
  scSpecTypeI128: "i128",
  scSpecTypeU256: "u256",
  scSpecTypeI256: "i256",
  scSpecTypeBytes: "Bytes",
  scSpecTypeString: "String",
  scSpecTypeSymbol: "Symbol",
  scSpecTypeAddress: "Address",
  scSpecTypeMuxedAddress: "MuxedAddress",
};

function xdrStr(v: xdr.XdrString): string {
  return v.toString();
}

export function formatScSpecType(typeDef: xdr.ScSpecTypeDef): string {
  const primitive = PRIMITIVE_LABELS[typeDef.type];
  if (primitive) return primitive;

  switch (typeDef.type) {
    case "scSpecTypeOption":
      return `Option<${formatScSpecType(typeDef.option.valueType)}>`;
    case "scSpecTypeResult":
      return `Result<${formatScSpecType(typeDef.result.okType)}, ${formatScSpecType(typeDef.result.errorType)}>`;
    case "scSpecTypeVec":
      return `Vec<${formatScSpecType(typeDef.vec.elementType)}>`;
    case "scSpecTypeMap":
      return `Map<${formatScSpecType(typeDef.map.keyType)}, ${formatScSpecType(typeDef.map.valueType)}>`;
    case "scSpecTypeTuple":
      return `(${typeDef.tuple.valueTypes.map(formatScSpecType).join(", ")})`;
    case "scSpecTypeBytesN":
      return `BytesN<${typeDef.bytesN.n}>`;
    case "scSpecTypeUdt":
      return xdrStr(typeDef.udt.name);
    default:
      return "Unknown";
  }
}

function optionalLib(v: xdr.XdrString): string | undefined {
  const s = xdrStr(v);
  return s.length > 0 ? s : undefined;
}

function formatEventDataFormat(fmt: xdr.ScSpecEventDataFormat): string {
  switch (fmt.name) {
    case "scSpecEventDataFormatSingleValue":
      return "single_value";
    case "scSpecEventDataFormatVec":
      return "vec";
    case "scSpecEventDataFormatMap":
      return "map";
    default:
      return String(fmt.name);
  }
}

/**
 * Decode concatenated XDR ScSpecEntry records from a Soroban `contractspecv0` section.
 */
export function parseContractSpecFromXdr(
  specBytes: Uint8Array,
  sourceLabel = "wasm"
): NormalizedContractSpec {
  const reader = new Reader(specBytes);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const schema = xdr.ScSpecEntry.schema as any;

  const functions: FunctionSpec[] = [];
  const structs: StructSpec[] = [];
  const unions: UnionSpec[] = [];
  const enums: EnumSpec[] = [];
  const errorEnums: ErrorEnumSpec[] = [];
  const events: EventSpec[] = [];

  try {
    while (reader.remaining > 0) {
      const wire = schema._read(reader, "ScSpecEntry");
      const entry = xdr.ScSpecEntry.fromXdrObject(wire);

      switch (entry.type) {
        case "scSpecEntryFunctionV0": {
          const fn = entry.functionV0;
          functions.push({
            name: xdrStr(fn.name),
            doc: xdrStr(fn.doc),
            inputs: fn.inputs.map((i) => ({
              name: xdrStr(i.name),
              type: formatScSpecType(i.type),
            })),
            outputs: fn.outputs.map(formatScSpecType),
          });
          break;
        }
        case "scSpecEntryUdtStructV0": {
          const st = entry.udtStructV0;
          structs.push({
            name: xdrStr(st.name),
            doc: xdrStr(st.doc),
            lib: optionalLib(st.lib),
            fields: st.fields.map((f) => ({
              name: xdrStr(f.name),
              type: formatScSpecType(f.type),
            })),
          });
          break;
        }
        case "scSpecEntryUdtUnionV0": {
          const un = entry.udtUnionV0;
          const cases: UnionCaseSpec[] = un.cases.map((c) => {
            if (c.type === "scSpecUdtUnionCaseVoidV0") {
              return {
                name: xdrStr(c.voidCase.name),
                kind: "void",
                types: [],
              };
            }
            return {
              name: xdrStr(c.tupleCase.name),
              kind: "tuple",
              types: c.tupleCase.type.map(formatScSpecType),
            };
          });
          unions.push({
            name: xdrStr(un.name),
            doc: xdrStr(un.doc),
            lib: optionalLib(un.lib),
            cases,
          });
          break;
        }
        case "scSpecEntryUdtEnumV0": {
          const en = entry.udtEnumV0;
          enums.push({
            name: xdrStr(en.name),
            doc: xdrStr(en.doc),
            lib: optionalLib(en.lib),
            cases: en.cases.map((c) => ({
              name: xdrStr(c.name),
              value: c.value,
            })),
          });
          break;
        }
        case "scSpecEntryUdtErrorEnumV0": {
          const err = entry.udtErrorEnumV0;
          errorEnums.push({
            name: xdrStr(err.name),
            doc: xdrStr(err.doc),
            lib: optionalLib(err.lib),
            cases: err.cases.map((c) => ({
              name: xdrStr(c.name),
              value: c.value,
            })),
          });
          break;
        }
        case "scSpecEntryEventV0": {
          const ev = entry.eventV0;
          events.push({
            name: xdrStr(ev.name),
            doc: xdrStr(ev.doc),
            lib: optionalLib(ev.lib),
            prefixTopics: ev.prefixTopics.map(xdrStr),
            params: ev.params.map((p) => ({
              name: xdrStr(p.name),
              type: formatScSpecType(p.type),
              location:
                p.location.name === "scSpecEventParamLocationTopicList"
                  ? "topic"
                  : "data",
            })),
            dataFormat: formatEventDataFormat(ev.dataFormat),
          });
          break;
        }
        default:
          break;
      }
    }
  } catch (err) {
    throw new Error(
      `Failed to decode contractspecv0 XDR in "${sourceLabel}": ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }

  return {
    sourceLabel,
    functions,
    structs,
    unions,
    enums,
    errorEnums,
    ...(events.length > 0 ? { events } : {}),
  };
}

/**
 * Decode XDR ScEnvMetaEntry records from a Soroban `contractenvmetav0` section.
 */
export function parseEnvMetaFromXdr(
  envMetaBytes: Uint8Array,
  sourceLabel = "wasm"
): EnvMetaSpec | undefined {
  const reader = new Reader(envMetaBytes);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const schema = xdr.ScEnvMetaEntry.schema as any;

  try {
    while (reader.remaining > 0) {
      const wire = schema._read(reader, "ScEnvMetaEntry");
      const entry = xdr.ScEnvMetaEntry.fromXdrObject(wire);
      if (entry.type === "scEnvMetaKindInterfaceVersion") {
        return {
          interfaceVersion: {
            protocol: entry.interfaceVersion.protocol,
            preRelease: entry.interfaceVersion.preRelease,
          },
        };
      }
    }
  } catch (err) {
    throw new Error(
      `Failed to decode contractenvmetav0 XDR in "${sourceLabel}": ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }
  return undefined;
}

/**
 * Parse a compiled Soroban `.wasm` binary into a normalized contract spec.
 */
export function parseWasmContractSpec(
  wasmBytes: Uint8Array,
  sourceLabel = "wasm"
): NormalizedContractSpec {
  const sections = extractWasmCustomSections(wasmBytes);
  const specBytes = sections.get("contractspecv0");
  if (!specBytes) {
    throw new Error(
      `No "contractspecv0" custom section found in WASM binary (${sourceLabel})`
    );
  }
  const spec = parseContractSpecFromXdr(specBytes, sourceLabel);
  const envMetaBytes = sections.get("contractenvmetav0");
  if (envMetaBytes) {
    const envMeta = parseEnvMetaFromXdr(envMetaBytes, sourceLabel);
    if (envMeta) {
      spec.envMeta = envMeta;
    }
  }
  return spec;
}
