import { afterEach, describe, expect, it, vi } from "vitest";
import { Address, rpc, xdr } from "@stellar/stellar-sdk";
import {
  DEFAULT_RPC_URLS,
  fetchContractWasmFromRpc,
  fetchWasmByHashFromRpc,
} from "../rpc-fetcher.js";

const VALID_CONTRACT_ID =
  "CCBW65LH6QB6N5ORT2WSMQZ2XUU7ZFGUJTPRYIJLB77UBZCKABRMUCPI";
const SAMPLE_HASH_BYTES = new Uint8Array(32).fill(0xab);
const SAMPLE_HASH_HEX = "ab".repeat(32);
const SAMPLE_WASM = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);

describe("rpc-fetcher", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exposes default RPC URLs for all supported networks including futurenet and local", () => {
    expect(DEFAULT_RPC_URLS.testnet).toContain("https://");
    expect(DEFAULT_RPC_URLS.mainnet).toContain("https://");
    expect(DEFAULT_RPC_URLS.futurenet).toContain("futurenet");
    expect(DEFAULT_RPC_URLS.local).toContain("http://localhost");
  });

  it("rejects invalid contract IDs and invalid WASM hashes before making RPC calls", async () => {
    await expect(
      fetchContractWasmFromRpc("NOT_A_CONTRACT", "testnet")
    ).rejects.toThrow(/Invalid Soroban contract ID/);

    await expect(
      fetchWasmByHashFromRpc("deadbeef", "testnet")
    ).rejects.toThrow(/64-character hex/);
  });

  it("fetches contract WASM bytecode from mocked RPC", async () => {
    const instanceVal = xdr.LedgerEntryData.contractData(
      new xdr.ContractDataEntry({
        ext: xdr.ExtensionPoint.v0(),
        contract: Address.fromString(VALID_CONTRACT_ID).toScAddress(),
        key: xdr.ScVal.scvLedgerKeyContractInstance(),
        durability: xdr.ContractDataDurability.persistent,
        val: xdr.ScVal.scvContractInstance(
          new xdr.ScContractInstance({
            executable: xdr.ContractExecutable.contractExecutableWasm(
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              SAMPLE_HASH_BYTES as any
            ),
            storage: null,
          })
        ),
      })
    );

    const codeVal = xdr.LedgerEntryData.contractCode(
      new xdr.ContractCodeEntry({
        ext: xdr.ContractCodeEntryExt.v0(),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        hash: SAMPLE_HASH_BYTES as any,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        code: SAMPLE_WASM as any,
      })
    );

    const spy = vi
      .spyOn(rpc.Server.prototype, "getLedgerEntries")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .mockResolvedValueOnce({ entries: [{ val: instanceVal }] } as any)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .mockResolvedValueOnce({ entries: [{ val: codeVal }] } as any);

    const res = await fetchContractWasmFromRpc(VALID_CONTRACT_ID, "local");
    expect(spy).toHaveBeenCalledTimes(2);
    expect(res.wasmHash).toBe(SAMPLE_HASH_HEX);
    expect(res.wasmBytes).toEqual(SAMPLE_WASM);
  });

  it("rejects Stellar Asset Contracts without a WASM executable", async () => {
    const sacVal = xdr.LedgerEntryData.contractData(
      new xdr.ContractDataEntry({
        ext: xdr.ExtensionPoint.v0(),
        contract: Address.fromString(VALID_CONTRACT_ID).toScAddress(),
        key: xdr.ScVal.scvLedgerKeyContractInstance(),
        durability: xdr.ContractDataDurability.persistent,
        val: xdr.ScVal.scvContractInstance(
          new xdr.ScContractInstance({
            executable: xdr.ContractExecutable.contractExecutableStellarAsset(),
            storage: null,
          })
        ),
      })
    );

    vi.spyOn(rpc.Server.prototype, "getLedgerEntries").mockResolvedValueOnce({
      entries: [{ val: sacVal }],
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    await expect(
      fetchContractWasmFromRpc(VALID_CONTRACT_ID, "testnet")
    ).rejects.toThrow(/Stellar Asset Contract/);
  });

  it("fetches WASM bytecode directly by 64-char hex hash and throws when missing", async () => {
    const codeVal = xdr.LedgerEntryData.contractCode(
      new xdr.ContractCodeEntry({
        ext: xdr.ContractCodeEntryExt.v0(),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        hash: SAMPLE_HASH_BYTES as any,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        code: SAMPLE_WASM as any,
      })
    );

    vi.spyOn(rpc.Server.prototype, "getLedgerEntries")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .mockResolvedValueOnce({ entries: [{ val: codeVal }] } as any)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .mockResolvedValueOnce({ entries: [] } as any);

    const ok = await fetchWasmByHashFromRpc(SAMPLE_HASH_HEX, "futurenet");
    expect(ok.wasmHash).toBe(SAMPLE_HASH_HEX);
    expect(ok.wasmBytes).toEqual(SAMPLE_WASM);

    await expect(
      fetchWasmByHashFromRpc(SAMPLE_HASH_HEX, "futurenet")
    ).rejects.toThrow(/not found or archived/);
  });
});
