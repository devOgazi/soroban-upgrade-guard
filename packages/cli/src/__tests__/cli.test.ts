import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parseFlags, runCli } from "../index.js";

function xdrU32(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

function xdrStr(s: string): number[] {
  const bytes = new TextEncoder().encode(s);
  const pad = (4 - (bytes.length % 4)) % 4;
  return [...xdrU32(bytes.length), ...bytes, ...new Array(pad).fill(0)];
}

function xdrFnEntry(name: string, outputs: number[] = []): Uint8Array {
  // kind=0 (scSpecEntryFunctionV0), doc="", name, inputs=[], outputs
  return new Uint8Array([
    ...xdrU32(0),
    ...xdrStr(""),
    ...xdrStr(name),
    ...xdrU32(0),
    ...xdrU32(outputs.length),
    ...outputs.flatMap((t) => xdrU32(t)),
  ]);
}

function xdrErrorEnumEntry(
  name: string,
  cases: Array<{ name: string; value: number }>
): Uint8Array {
  // kind=4 (scSpecEntryUdtErrorEnumV0), doc="", lib="", name, cases=[doc="", name, value]
  return new Uint8Array([
    ...xdrU32(4),
    ...xdrStr(""),
    ...xdrStr(""),
    ...xdrStr(name),
    ...xdrU32(cases.length),
    ...cases.flatMap((c) => [...xdrStr(""), ...xdrStr(c.name), ...xdrU32(c.value)]),
  ]);
}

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

function buildWasm(chunks: Uint8Array[]): Uint8Array {
  const payload = new Uint8Array(chunks.reduce((s, c) => s + c.length, 0));
  let off = 0;
  for (const c of chunks) {
    payload.set(c, off);
    off += c.length;
  }
  const nameBytes = new TextEncoder().encode("contractspecv0");
  const nameLen = encodeVarUint(nameBytes.length);
  const body = new Uint8Array(nameLen.length + nameBytes.length + payload.length);
  body.set(nameLen, 0);
  body.set(nameBytes, nameLen.length);
  body.set(payload, nameLen.length + nameBytes.length);

  const secLen = encodeVarUint(body.length);
  const wasm = new Uint8Array(8 + 1 + secLen.length + body.length);
  wasm.set([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00], 0);
  wasm[8] = 0x00;
  wasm.set(secLen, 9);
  wasm.set(body, 9 + secLen.length);
  return wasm;
}

const tempDirs: string[] = [];
function makeTempDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "sug-cli-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("cli", () => {
  it("parses boolean flags before positionals, --flag=value, and repeatable flags", () => {
    const parsed = parseFlags([
      "--json",
      "./contract.wasm",
      "--format=markdown",
      "--ignore-rule",
      "SUG_FN_REMOVED",
      "--ignore-rule=SUG_STRUCT_FIELD_ADDED",
    ]);
    expect(parsed.flags.json).toBe(true);
    expect(parsed.positional).toEqual(["./contract.wasm"]);
    expect(parsed.flags.format).toBe("markdown");
    expect(parsed.flags["ignore-rule"]).toEqual([
      "SUG_FN_REMOVED",
      "SUG_STRUCT_FIELD_ADDED",
    ]);

    expect(() => parseFlags(["--bogus"])).toThrow(/Unknown flag/);
  });

  it("rejects invalid --fail-on, --network, and --format values", async () => {
    const dir = makeTempDir();
    const wasmPath = path.join(dir, "a.wasm");
    writeFileSync(wasmPath, buildWasm([xdrFnEntry("ping")]));

    const io = { stdout: () => {}, stderr: () => {} };
    await expect(
      runCli(["diff", "--from-wasm", wasmPath, "--to-wasm", wasmPath, "--fail-on", "break"], io)
    ).rejects.toThrow(/Invalid --fail-on/);

    await expect(
      runCli(["diff", "--from-wasm", wasmPath, "--to-wasm", wasmPath, "--format", "xml"], io)
    ).rejects.toThrow(/Invalid --format/);

    await expect(
      runCli(["inspect", "--network", "devnet", wasmPath], io)
    ).rejects.toThrow(/Invalid network/);
  });

  it("inspects a WASM file including error enums and supports --json before positional", async () => {
    const dir = makeTempDir();
    const wasmPath = path.join(dir, "contract.wasm");
    writeFileSync(
      wasmPath,
      buildWasm([
        xdrFnEntry("ping", [4]),
        xdrErrorEnumEntry("ContractError", [{ name: "Unauthorized", value: 1 }]),
      ])
    );

    const out: string[] = [];
    const code = await runCli(["inspect", "--json", wasmPath], {
      stdout: (m) => out.push(m),
      stderr: () => {},
    });
    expect(code).toBe(0);
    const parsed = JSON.parse(out.join("\n"));
    expect(parsed.functions[0].name).toBe("ping");
    expect(parsed.errorEnums[0].name).toBe("ContractError");

    const textOut: string[] = [];
    await runCli(["inspect", wasmPath], {
      stdout: (m) => textOut.push(m),
      stderr: () => {},
    });
    expect(textOut.join("\n")).toContain("Error Enums:");
    expect(textOut.join("\n")).toContain("Unauthorized=1");
  });

  it("returns exit code 1 on breaking diff, 0 when suppressed, and writes --output", async () => {
    const dir = makeTempDir();
    const v1Path = path.join(dir, "v1.wasm");
    const v2Path = path.join(dir, "v2.wasm");
    const reportPath = path.join(dir, "report.md");
    const cfgPath = path.join(dir, "guard.json");

    writeFileSync(v1Path, buildWasm([xdrFnEntry("ping")]));
    writeFileSync(v2Path, buildWasm([xdrFnEntry("pong")]));

    const codeFail = await runCli(
      [
        "diff",
        "--from-wasm",
        v1Path,
        "--to-wasm",
        v2Path,
        "--format",
        "markdown",
        "-o",
        reportPath,
      ],
      { stdout: () => {}, stderr: () => {} }
    );
    expect(codeFail).toBe(1);
    expect(readFileSync(reportPath, "utf8")).toContain("🛑 BLOCK");

    writeFileSync(cfgPath, JSON.stringify({ ignoreRules: ["SUG_FN_REMOVED"] }));
    const codePass = await runCli(
      [
        "diff",
        "--from-wasm",
        v1Path,
        "--to-wasm",
        v2Path,
        "--config",
        cfgPath,
      ],
      { stdout: () => {}, stderr: () => {} }
    );
    expect(codePass).toBe(0);
  });
});
