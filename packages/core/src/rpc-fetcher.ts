import { Address, rpc, xdr } from "@stellar/stellar-sdk";
import type { NetworkPreset } from "./types.js";

export const DEFAULT_RPC_URLS: Record<NetworkPreset, string> = {
  testnet: "https://soroban-testnet.stellar.org",
  mainnet: "https://mainnet.sorobanrpc.com",
  futurenet: "https://rpc-futurenet.stellar.org",
  local: "http://localhost:8000/soroban/rpc",
};

const CONTRACT_ID_REGEX = /^C[A-Z2-7]{55}$/;
const WASM_HASH_HEX_REGEX = /^[0-9a-fA-F]{64}$/;

export interface RpcFetchOptions {
  rpcUrl?: string;
  headers?: Record<string, string>;
  allowHttp?: boolean;
  timeout?: number;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function normalizeRpcOptions(
  network: NetworkPreset,
  rpcUrlOrOpts?: string | RpcFetchOptions
): { url: string; serverOpts: rpc.Server.Options } {
  const opts: RpcFetchOptions =
    typeof rpcUrlOrOpts === "string"
      ? { rpcUrl: rpcUrlOrOpts }
      : (rpcUrlOrOpts ?? {});
  const url = opts.rpcUrl ?? DEFAULT_RPC_URLS[network];
  const allowHttp =
    opts.allowHttp ?? (network === "local" || url.startsWith("http://"));
  return {
    url,
    serverOpts: {
      allowHttp,
      ...(opts.headers ? { headers: opts.headers } : {}),
      ...(opts.timeout !== undefined ? { timeout: opts.timeout } : {}),
    },
  };
}

export interface RemoteContractWasm {
  contractId: string;
  network: NetworkPreset;
  wasmHash: string;
  wasmBytes: Uint8Array;
}

export interface RemoteWasmByHash {
  network: NetworkPreset;
  wasmHash: string;
  wasmBytes: Uint8Array;
}

/**
 * Fetch compiled WASM bytecode directly by its 64-character hex SHA-256 hash via Soroban RPC.
 */
export async function fetchWasmByHashFromRpc(
  wasmHashHex: string,
  network: NetworkPreset = "testnet",
  rpcUrlOrOpts?: string | RpcFetchOptions
): Promise<RemoteWasmByHash> {
  const normalizedHash = wasmHashHex.trim().toLowerCase();
  if (!WASM_HASH_HEX_REGEX.test(normalizedHash)) {
    throw new Error(
      `Invalid WASM hash "${wasmHashHex}": expected a 64-character hex string`
    );
  }

  const { url, serverOpts } = normalizeRpcOptions(network, rpcUrlOrOpts);
  const server = new rpc.Server(url, serverOpts);

  const wasmKey = xdr.LedgerKey.contractCode(
    new xdr.LedgerKeyContractCode({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      hash: hexToBytes(normalizedHash) as any,
    })
  );

  const codeRes = await server.getLedgerEntries(wasmKey);
  const codeEntry = (codeRes.entries ?? [])[0];
  if (!codeEntry || codeEntry.val.type !== "contractCode") {
    throw new Error(
      `Contract WASM bytecode not found or archived on ${network} for hash ${normalizedHash}`
    );
  }

  return {
    network,
    wasmHash: normalizedHash,
    wasmBytes: codeEntry.val.contractCode.code,
  };
}

/**
 * Fetch the live compiled WASM bytecode of a deployed Soroban contract via RPC.
 */
export async function fetchContractWasmFromRpc(
  contractId: string,
  network: NetworkPreset = "testnet",
  rpcUrlOrOpts?: string | RpcFetchOptions
): Promise<RemoteContractWasm> {
  const trimmedId = contractId.trim();
  if (!CONTRACT_ID_REGEX.test(trimmedId)) {
    throw new Error(
      `Invalid Soroban contract ID "${contractId}": expected a 56-character C... StrKey`
    );
  }

  const { url, serverOpts } = normalizeRpcOptions(network, rpcUrlOrOpts);
  const server = new rpc.Server(url, serverOpts);

  const instanceKey = xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: Address.fromString(trimmedId).toScAddress(),
      key: xdr.ScVal.scvLedgerKeyContractInstance(),
      durability: xdr.ContractDataDurability.persistent,
    })
  );

  const instanceRes = await server.getLedgerEntries(instanceKey);
  const instanceEntry = (instanceRes.entries ?? [])[0];
  if (!instanceEntry) {
    throw new Error(
      `Contract instance not found or archived on ${network}: ${trimmedId}`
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
      `Contract ${trimmedId} does not reference a WASM executable (may be a Stellar Asset Contract)`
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
      `Contract WASM bytecode not found or archived for ${trimmedId}`
    );
  }

  return {
    contractId: trimmedId,
    network,
    wasmHash: bytesToHex(wasmHashBytes),
    wasmBytes: codeEntry.val.contractCode.code,
  };
}
