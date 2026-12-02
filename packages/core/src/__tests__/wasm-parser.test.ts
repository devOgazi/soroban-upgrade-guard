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

function buildCustomSection(name: string, payload: Uint8Array): Uint8Array {
  const nameBytes = new TextEncoder().encode(name);
  const nameLenVar = encodeVarUint(nameBytes.length);
  const sectionBody = new Uint8Array(
    nameLenVar.length + nameBytes.length + payload.length
  );
  sectionBody.set(nameLenVar, 0);
  sectionBody.set(nameBytes, nameLenVar.length);
  sectionBody.set(payload, nameLenVar.length + nameBytes.length);

  const secLenVar = encodeVarUint(sectionBody.length);
  const section = new Uint8Array(1 + secLenVar.length + sectionBody.length);
  section[0] = 0x00; // custom section id
  section.set(secLenVar, 1);
  section.set(sectionBody, 1 + secLenVar.length);
  return section;
}

function buildWasmFromSections(
  sections: Array<{ name: string; payload: Uint8Array }>
): Uint8Array {
  const encodedSections = sections.map((s) =>
    buildCustomSection(s.name, s.payload)
  );
  const totalLen =
    8 + encodedSections.reduce((sum, sec) => sum + sec.length, 0);
  const wasm = new Uint8Array(totalLen);
  wasm.set([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00], 0);
  let off = 8;
  for (const sec of encodedSections) {
    wasm.set(sec, off);
    off += sec.length;
  }
  return wasm;
}

function concatEntriesXdr(entries: Array<{ toXdr(): Uint8Array }>): Uint8Array {
  const xdrChunks = entries.map((e) => e.toXdr());
  const totalXdrLen = xdrChunks.reduce((s, c) => s + c.length, 0);
  const payload = new Uint8Array(totalXdrLen);
  let off = 0;
  for (const chunk of xdrChunks) {
    payload.set(chunk, off);
    off += chunk.length;
  }
  return payload;
}

function buildSyntheticWasmWithSpec(entries: xdr.ScSpecEntry[]): Uint8Array {
  return buildWasmFromSections([
    { name: "contractspecv0", payload: concatEntriesXdr(entries) },
  ]);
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

  it("concatenates multiple contractspecv0 sections and preserves UDT lib namespaces", () => {
    const fnEntry = xdr.ScSpecEntry.fromXdrObject({
      kind: 0,
      functionV0: {
        doc: "",
        name: "ping",
        inputs: [],
        outputs: [{ type: 4 }],
      },
    });
    const structA = xdr.ScSpecEntry.fromXdrObject({
      kind: 1,
      udtStructV0: {
        doc: "",
        lib: "module_a",
        name: "State",
        fields: [{ doc: "", name: "count", type: { type: 4 } }],
      },
    });
    const structB = xdr.ScSpecEntry.fromXdrObject({
      kind: 1,
      udtStructV0: {
        doc: "",
        lib: "module_b",
        name: "State",
        fields: [{ doc: "", name: "active", type: { type: 1 } }],
      },
    });

    const wasm = buildWasmFromSections([
      { name: "contractspecv0", payload: concatEntriesXdr([fnEntry, structA]) },
      { name: "contractspecv0", payload: concatEntriesXdr([structB]) },
    ]);

    const spec = parseWasmContractSpec(wasm, "multi.wasm");
    expect(spec.functions).toHaveLength(1);
    expect(spec.structs).toHaveLength(2);
    expect(spec.structs[0].lib).toBe("module_a");
    expect(spec.structs[1].lib).toBe("module_b");
  });

  it("decodes scSpecEntryEventV0 and contractenvmetav0 sections", () => {
    const fnEntry = xdr.ScSpecEntry.fromXdrObject({
      kind: 0,
      functionV0: { doc: "", name: "transfer", inputs: [], outputs: [] },
    });
    const eventEntry = xdr.ScSpecEntry.fromXdrObject({
      kind: 5,
      eventV0: {
        doc: "Transfer event",
        lib: "",
        name: "Transfer",
        prefixTopics: ["transfer"],
        params: [
          { doc: "", name: "from", type: { type: 19 }, location: 1 },
          { doc: "", name: "amount", type: { type: 11 }, location: 0 },
        ],
        dataFormat: 0,
      },
    });
    const envMeta = xdr.ScEnvMetaEntry.scEnvMetaKindInterfaceVersion(
      new xdr.ScEnvMetaEntryInterfaceVersion({
        protocol: 22,
        preRelease: 0,
      })
    );

    const wasm = buildWasmFromSections([
      {
        name: "contractspecv0",
        payload: concatEntriesXdr([fnEntry, eventEntry]),
      },
      { name: "contractenvmetav0", payload: envMeta.toXdr() },
    ]);

    const spec = parseWasmContractSpec(wasm, "events.wasm");
    expect(spec.envMeta).toEqual({
      interfaceVersion: { protocol: 22, preRelease: 0 },
    });
    expect(spec.events).toHaveLength(1);
    expect(spec.events?.[0]).toEqual({
      name: "Transfer",
      doc: "Transfer event",
      prefixTopics: ["transfer"],
      params: [
        { name: "from", type: "Address", location: "topic" },
        { name: "amount", type: "i128", location: "data" },
      ],
      dataFormat: "single_value",
    });
  });

  it("throws clear errors for invalid magic, unsupported version, missing spec, or corrupt XDR", () => {
    expect(() =>
      parseWasmContractSpec(new Uint8Array([1, 2, 3, 4]), "bad.wasm")
    ).toThrow(/magic/i);

    expect(() =>
      parseWasmContractSpec(
        new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x02, 0x00, 0x00, 0x00]),
        "v2.wasm"
      )
    ).toThrow(/version/i);

    const noSpec = buildWasmFromSections([
      { name: "other", payload: new Uint8Array([1, 2, 3]) },
    ]);
    expect(() => parseWasmContractSpec(noSpec, "nospec.wasm")).toThrow(
      /contractspecv0/
    );

    const badXdr = buildWasmFromSections([
      { name: "contractspecv0", payload: new Uint8Array([0xff, 0xff]) },
    ]);
    expect(() => parseWasmContractSpec(badXdr, "corrupt.wasm")).toThrow(
      /corrupt\.wasm/
    );
  });
});
