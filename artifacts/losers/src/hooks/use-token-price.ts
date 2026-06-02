import {
  useGetTokenPrice,
  getGetTokenPriceQueryKey,
} from "@workspace/api-client-react";

const ADDR_RE = /^0x[0-9a-fA-F]{40}$/;

export type TokenPriceState = {
  isLoading: boolean;
  priceUsd: number | null; // null when unpriceable / not yet loaded
  source: string | null;
  symbol: string | null;
  /** true when the lookup completed but no market price exists for the token. */
  unpriceable: boolean;
};

/**
 * Fetches a token's USD price from the api-server (DexScreener → nad.fun).
 * Returns `unpriceable: true` when the server responds 404 (no market), which
 * the locker uses to reject the token with a disclaimer.
 */
export function useTokenPrice(address?: string): TokenPriceState {
  const normalized = address?.trim() ?? "";
  const enabled = ADDR_RE.test(normalized);

  const q = useGetTokenPrice(normalized, {
    query: {
      queryKey: getGetTokenPriceQueryKey(normalized),
      enabled,
      retry: false,
      staleTime: 30_000,
      refetchInterval: 60_000,
    },
  });

  const status = (q.error as { status?: number } | null)?.status;
  const unpriceable = enabled && status === 404;

  const priceNum =
    q.data && typeof q.data.priceUsd === "string"
      ? Number(q.data.priceUsd)
      : null;

  return {
    isLoading: enabled && q.isLoading,
    priceUsd:
      priceNum && Number.isFinite(priceNum) && priceNum > 0 ? priceNum : null,
    source: q.data?.source ?? null,
    symbol: q.data?.symbol ?? null,
    unpriceable,
  };
}
