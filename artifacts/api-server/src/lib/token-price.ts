import { logger } from "./logger";

/**
 * Resolves the USD price of an ERC-20 token on Monad.
 *
 * Strategy:
 *   1. DexScreener — clean per-token API; covers DEX-listed / graduated tokens.
 *   2. nad.fun     — official nad.fun v2 API for bonding-curve ("V2") tokens like
 *                    $LOSERS. A single deterministic per-token market lookup
 *                    (https://api.nad.fun/trade/market/{token}) that returns the
 *                    canonical `price_usd` — covers both pre-graduation curve and
 *                    post-graduation DEX markets.
 *
 * Results (including "not found") are cached briefly so repeated lookups (e.g.
 * the $LOSERS fee denominator) don't hammer the upstreams, with single-flight
 * dedup so concurrent requests for the same token collapse into one fetch.
 */

export type TokenPrice = {
  address: string;
  priceUsd: string;
  source: "dexscreener" | "nad.fun";
  symbol: string | null;
  decimals: number | null;
};

const POSITIVE_TTL_MS = 60_000;
const NEGATIVE_TTL_MS = 30_000;
const FETCH_TIMEOUT_MS = 6_000;
// Official nad.fun v2 API (mainnet). The per-token market endpoint returns the
// canonical `price_usd`/`price_native` for a single token in one request.
const NADFUN_API_BASE = "https://api.nad.fun";

type CacheEntry = { value: TokenPrice | null; expiresAt: number };

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<TokenPrice | null>>();

function isValidAddress(address: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(address);
}

async function fetchJson(url: string): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    return (await res.json()) as unknown;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function toPositiveNumberString(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return String(value);
}

/** DexScreener: pick the highest-liquidity Monad pair where our token is the base. */
async function fromDexScreener(address: string): Promise<TokenPrice | null> {
  const data = await fetchJson(
    `https://api.dexscreener.com/latest/dex/tokens/${address}`,
  );
  if (!data || typeof data !== "object") return null;
  const pairs = (data as { pairs?: unknown }).pairs;
  if (!Array.isArray(pairs)) return null;

  const target = address.toLowerCase();
  // DexScreener's `priceUsd` is always the BASE token's USD price, so we must
  // only consider pairs where our token is the base — otherwise we'd return a
  // different token's price and miscompute the fee.
  const candidates = pairs
    .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
    .filter((p) => String(p.chainId ?? "").toLowerCase() === "monad")
    .filter(
      (p) =>
        String(
          (p.baseToken as Record<string, unknown>)?.address ?? "",
        ).toLowerCase() === target,
    )
    .filter((p) => toPositiveNumberString(p.priceUsd) !== null);
  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const la = Number((a.liquidity as { usd?: unknown })?.usd ?? 0);
    const lb = Number((b.liquidity as { usd?: unknown })?.usd ?? 0);
    return lb - la;
  });

  const best = candidates[0];
  if (!best) return null;
  const priceUsd = toPositiveNumberString(best.priceUsd);
  if (!priceUsd) return null;

  const base = best.baseToken as Record<string, unknown> | undefined;
  const symbol = base?.symbol as string | undefined;

  return {
    address: target,
    priceUsd,
    source: "dexscreener",
    symbol: symbol ?? null,
    decimals: null,
  };
}

/**
 * nad.fun official v2 API: one deterministic per-token market lookup.
 *
 * `GET /trade/market/{token}` -> `{ market_info: { token_id, price_usd, ... } }`.
 * Reads the canonical `price_usd` directly (no paginated scan, so the result
 * can't drift between calls). The market endpoint carries the quote token's
 * symbol, not the project token's, so we leave `symbol` null — callers read the
 * locked token's symbol on-chain. nad.fun tokens are standard 18-decimal ERC20s.
 */
async function fromNadFun(address: string): Promise<TokenPrice | null> {
  const target = address.toLowerCase();
  const data = await fetchJson(`${NADFUN_API_BASE}/trade/market/${target}`);
  if (!data || typeof data !== "object") return null;

  const market = (data as { market_info?: unknown }).market_info;
  if (!market || typeof market !== "object") return null;
  const m = market as Record<string, unknown>;

  // Guard against an unexpected payload returning a different token's market.
  const id = String(m.token_id ?? "").toLowerCase();
  if (id && id !== target) return null;

  const priceUsd = toPositiveNumberString(m.price_usd);
  if (!priceUsd) return null;

  return {
    address: target,
    priceUsd,
    source: "nad.fun",
    symbol: null,
    decimals: 18,
  };
}

async function resolve(address: string): Promise<TokenPrice | null> {
  const fromDex = await fromDexScreener(address);
  if (fromDex) return fromDex;
  const fromNad = await fromNadFun(address);
  if (fromNad) return fromNad;
  return null;
}

/**
 * Returns the USD price for `address`, or null when no market can price it.
 * Validates and lowercases the address; caches positive and negative results.
 */
export async function getTokenPriceUsd(
  address: string,
): Promise<TokenPrice | null> {
  if (!isValidAddress(address)) return null;
  const key = address.toLowerCase();

  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const existing = inflight.get(key);
  if (existing) return existing;

  const task = resolve(key)
    .then((value) => {
      cache.set(key, {
        value,
        expiresAt: Date.now() + (value ? POSITIVE_TTL_MS : NEGATIVE_TTL_MS),
      });
      return value;
    })
    .catch((err) => {
      logger.error({ err, token: key }, "token price lookup failed");
      return null;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, task);
  return task;
}
