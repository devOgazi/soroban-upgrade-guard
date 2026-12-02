import { Address, rpc, xdr } from "@stellar/stellar-sdk";
import type { NetworkPreset } from "./types.js";

const DEFAULT_RPC_URLS: Record<NetworkPreset, string> = {
  testnet: "https://soroban-testnet.stellar.org",
  mainnet: "https://mainnet.sorobanrpc.com",
  futurenet: "https://rpc-futurenet.stellar.org",
  local: "http://localhost:8000/soroban/rpc",
};

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export interface RemoteContractWasm {
  contractId: string;
  network: NetworkPreset;
  wasmHash: string;
  wasmBytes: Uint8Array;
}

/**
 * Fetch the live compiled WASM bytecode of a deployed Soroban contract via RPC.
 */
export async function fetchContractWasmFromRpc(
  contractId: string,
  network: NetworkPreset = "testnet",
  rpcUrl?: string
): Promise<RemoteContractWasm> {
  const server = new rpc.Server(rpcUrl ?? DEFAULT_RPC_URLS[network]);

  const instanceKey = xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: Address.fromString(contractId).toScAddress(),
      key: xdr.ScVal.scvLedgerKeyContractInstance(),
      durability: xdr.ContractDataDurability.persistent,
    })
  );

  const instanceRes = await server.getLedgerEntries(instanceKey);
  const instanceEntry = (instanceRes.entries ?? [])[0];
  if (!instanceEntry) {
    throw new Error(
      `Contract instance not found or archived on ${network}: ${contractId}`
    );
  }

  let wasmHashBytes: Uint8Array | null = null;
  const val = instanceEntry.val;
  if (val.type === "contractData") {
    const scVal = val.contractData.val;
    if (scVal.type === "scvContractInstance") {
      const exec = scVal.instance.executable;
      if (exec.type === "contractExecutableWasm") {
        wasmHashBytes = exec.wasmHash.value;
      }
    }
  }

  if (!wasmHashBytes) {
    throw new Error(
      `Contract ${contractId} does not reference a WASM executable (may be a Stellar Asset Contract)`
    );
  }

  const wasmKey = xdr.LedgerKey.contractCode(
    new xdr.LedgerKeyContractCode({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      hash: wasmHashBytes as any,
    })
  );

  const codeRes = await server.getLedgerEntries(wasmKey);
  const codeEntry = (codeRes.entries ?? [])[0];
  if (!codeEntry || codeEntry.val.type !== "contractCode") {
    throw new Error(
      `Contract WASM bytecode not found or archived for ${contractId}`
    );
  }

  return {
    contractId,
    network,
    wasmHash: bytesToHex(wasmHashBytes),
    wasmBytes: codeEntry.val.contractCode.code,
  };
}
