import { describe, expect, it } from "vitest";
import { xdr } from "@stellar/stellar-sdk";
import { parseWasmContractSpec } from "../wasm-parser.js";

function encodeVarUint(n: number): number[] {
  const out: number[] = [];
  let val = n >>> 0;
  do {
    let b = val & 0x7f;
    val >>>= 7;
    if (val !== 0) b |= 0x80;
    out.push(b);
  } while (val !== 0);
  return out;
}

function buildSyntheticWasmWithSpec(entries: xdr.ScSpecEntry[]): Uint8Array {
  const xdrChunks = entries.map((e) => e.toXdr());
  const totalXdrLen = xdrChunks.reduce((s, c) => s + c.length, 0);
  const specPayload = new Uint8Array(totalXdrLen);
  let off = 0;
  for (const chunk of xdrChunks) {
    specPayload.set(chunk, off);
    off += chunk.length;
  }

  const nameBytes = new TextEncoder().encode("contractspecv0");
  const sectionBody = new Uint8Array(
    encodeVarUint(nameBytes.length).length + nameBytes.length + specPayload.length
  );
  const nameLenVar = encodeVarUint(nameBytes.length);
  sectionBody.set(nameLenVar, 0);
  sectionBody.set(nameBytes, nameLenVar.length);
  sectionBody.set(specPayload, nameLenVar.length + nameBytes.length);

  const secLenVar = encodeVarUint(sectionBody.length);
  const wasm = new Uint8Array(8 + 1 + secLenVar.length + sectionBody.length);
  // WASM magic + version 1
  wasm.set([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00], 0);
  wasm[8] = 0x00; // custom section id
  wasm.set(secLenVar, 9);
  wasm.set(sectionBody, 9 + secLenVar.length);
  return wasm;
}

describe("wasm-parser", () => {
  it("extracts and decodes contractspecv0 custom section from WASM bytes", () => {
    const fnEntry = xdr.ScSpecEntry.fromXdrObject({
      kind: 0,
      functionV0: {
        doc: "Initialize contract",
        name: "initialize",
        inputs: [
          { doc: "", name: "admin", type: { type: 19 } }, // Address
          { doc: "", name: "fee_bps", type: { type: 4 } }, // u32
        ],
        outputs: [],
      },
    });

    const structEntry = xdr.ScSpecEntry.fromXdrObject({
      kind: 1,
      udtStructV0: {
        doc: "",
        lib: "",
        name: "Config",
        fields: [
          { doc: "", name: "admin", type: { type: 19 } },
          { doc: "", name: "fee_bps", type: { type: 4 } },
        ],
      },
    });

    const enumEntry = xdr.ScSpecEntry.fromXdrObject({
      kind: 3,
      udtEnumV0: {
        doc: "",
        lib: "",
        name: "Status",
        cases: [
          { doc: "", name: "Active", value: 0 },
          { doc: "", name: "Paused", value: 1 },
        ],
      },
    });

    const wasm = buildSyntheticWasmWithSpec([fnEntry, structEntry, enumEntry]);
    const spec = parseWasmContractSpec(wasm, "synthetic.wasm");

    expect(spec.functions).toHaveLength(1);
    expect(spec.functions[0].name).toBe("initialize");
    expect(spec.functions[0].inputs).toEqual([
      { name: "admin", type: "Address" },
      { name: "fee_bps", type: "u32" },
    ]);

    expect(spec.structs).toHaveLength(1);
    expect(spec.structs[0].name).toBe("Config");
    expect(spec.enums).toHaveLength(1);
    expect(spec.enums[0].cases[1]).toEqual({ name: "Paused", value: 1 });
  });
});
