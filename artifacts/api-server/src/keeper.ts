import {
  createWalletClient,
  http,
  formatUnits,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { logger } from "./lib/logger";
import {
  monadMainnet,
  publicClient,
  withRpcLimit,
  STREAMER_ADDRESS,
  streamerAbi,
  TOKEN_DECIMALS,
} from "./lib/chain";

// Trustless Sablier -> staking reward top-up keeper.
//
// The streamer's poke() is permissionless (anyone can call it) and can only ever
// move funds from the public Sablier stream into the staking reward pool. This
// keeper just pays gas to call it on a cadence so funding is automatic — the key
// has NO special authority and can never divert funds. When the streamer address
// or keeper key is not configured, the keeper stays off.

const RPC_URL = process.env["MONAD_RPC_URL"] ?? "https://rpc.monad.xyz";

// Poll cadence. Floored at 60s and defaulted to 6h; a malformed value falls
// back to the default rather than crashing the server at boot.
const DEFAULT_INTERVAL_MS = 6 * 60 * 60 * 1000;
const KEEPER_INTERVAL_MS = (() => {
  const raw = process.env["KEEPER_INTERVAL_MS"];
  if (!raw) return DEFAULT_INTERVAL_MS;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 60_000) {
    logger.warn({ raw }, `KEEPER_INTERVAL_MS invalid (need >= 60000ms) — using default ${DEFAULT_INTERVAL_MS}ms.`);
    return DEFAULT_INTERVAL_MS;
  }
  return Math.floor(n);
})();

// Optional native value (MON) to send with each poke to cover the Sablier
// withdraw fee, in wei. Default 0 — set if the stream's minimum fee is non-zero.
// A malformed value falls back to 0 rather than crashing the server at boot.
const KEEPER_POKE_VALUE_WEI = (() => {
  const raw = process.env["KEEPER_POKE_VALUE_WEI"]?.trim();
  if (!raw) return 0n;
  try {
    const v = BigInt(raw);
    if (v < 0n) throw new Error("negative");
    return v;
  } catch {
    logger.warn({ raw }, "KEEPER_POKE_VALUE_WEI invalid (need a non-negative integer) — using 0.");
    return 0n;
  }
})();

function resolveKey(): Hex | null {
  const raw = process.env["STREAMER_KEEPER_PRIVATE_KEY"]?.trim();
  if (!raw) return null;
  const k = raw.startsWith("0x") ? raw : `0x${raw}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(k)) {
    logger.warn("STREAMER_KEEPER_PRIVATE_KEY is set but malformed — keeper disabled.");
    return null;
  }
  return k as Hex;
}

async function pokeOnce(account: ReturnType<typeof privateKeyToAccount>): Promise<void> {
  const streamer = STREAMER_ADDRESS;
  if (!streamer) return;

  const walletClient = createWalletClient({
    account,
    chain: monadMainnet,
    transport: http(RPC_URL, { retryCount: 3, retryDelay: 500, timeout: 15_000 }),
  });

  // Simulate first so we don't burn gas on a no-op (and to surface reverts).
  const { result, request } = await withRpcLimit(() =>
    publicClient.simulateContract({
      account,
      address: streamer,
      abi: streamerAbi,
      functionName: "poke",
      value: KEEPER_POKE_VALUE_WEI,
    }),
  );

  const forwarded = result as bigint;
  if (forwarded === 0n) {
    // Nothing streamed yet / below dust threshold — skip the tx to save gas.
    logger.debug("keeper: poke would forward 0 — skipping tx this cycle.");
    return;
  }

  const hash = await withRpcLimit(() => walletClient.writeContract(request));
  logger.info(
    { hash, forwarded: formatUnits(forwarded, TOKEN_DECIMALS) },
    "keeper: poke() submitted — topping up staking reward pool",
  );
  await withRpcLimit(() => publicClient.waitForTransactionReceipt({ hash }));
  logger.info({ hash }, "keeper: poke() confirmed");
}

/**
 * Start the background keeper loop. No-op (logs why) unless both the streamer
 * address and a keeper private key are configured.
 */
export function startKeeperLoop(): void {
  const key = resolveKey();
  if (!STREAMER_ADDRESS || !key) {
    logger.info(
      { hasStreamer: !!STREAMER_ADDRESS, hasKey: !!key },
      "keeper: not configured (need STREAMER_ADDRESS + STREAMER_KEEPER_PRIVATE_KEY) — staying off.",
    );
    return;
  }

  const account = privateKeyToAccount(key);
  logger.info(
    { keeper: account.address, streamer: STREAMER_ADDRESS, intervalMs: KEEPER_INTERVAL_MS },
    "keeper: started",
  );

  const tick = async () => {
    try {
      await pokeOnce(account);
    } catch (err) {
      logger.warn({ err }, "keeper: poke cycle failed (will retry next interval)");
    }
  };

  // Run shortly after boot, then on the interval.
  setTimeout(tick, 10_000);
  setInterval(tick, KEEPER_INTERVAL_MS);
}
