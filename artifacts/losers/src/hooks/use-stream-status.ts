import { useMemo } from "react";
import { useReadContracts } from "wagmi";
import { formatUnits } from "viem";
import {
  STREAMER_ADDRESS,
  SABLIER_FLOW_ADDRESS,
  SABLIER_STREAM_ID,
  TOKEN_DECIMALS,
  MAINNET_CHAIN_ID,
  streamerAbi,
  sablierFlowAbi,
} from "@/lib/contracts";

export type StreamStatus = {
  configured: boolean; // streamer address is set
  isLoading: boolean;
  hasStream: boolean; // a non-zero stream id is configured on-chain
  streamId: string | undefined;
  withdrawable: number; // $LOSERS currently queued in the stream, ready to poke
  ratePerSec: number; // $LOSERS/sec the stream is releasing
  paused: boolean; // the Sablier sender has paused the stream
};

const toNumber = (v: unknown, decimals = TOKEN_DECIMALS) =>
  typeof v === "bigint" ? Number(formatUnits(v, decimals)) : 0;

/**
 * Reads the live Sablier reward stream state when the streamer is configured.
 * Resolves the stream id from the streamer contract on-chain (falling back to
 * the build-time VITE_SABLIER_STREAM_ID), then reads the withdrawable amount,
 * release rate, and paused flag from the Sablier Flow contract. All reads are
 * pinned to mainnet so disconnected visitors still see live data.
 *
 * Returns configured=false (and zeros) when the streamer isn't set, so callers
 * fall back gracefully to no surfacing.
 */
export function useStreamStatus(): StreamStatus {
  const enabled = !!STREAMER_ADDRESS;

  // Step 1: resolve the on-chain stream id (and dust threshold) from the streamer.
  const streamerReads = useReadContracts({
    allowFailure: true,
    contracts: STREAMER_ADDRESS
      ? [
          {
            address: STREAMER_ADDRESS,
            abi: streamerAbi,
            functionName: "streamId",
            chainId: MAINNET_CHAIN_ID,
          },
        ]
      : [],
    query: { enabled, refetchInterval: 30_000 },
  });

  // Resolve the stream id with the on-chain value as the authority. A successful
  // read of 0 means "intentionally not set" — do NOT fall back to env in that
  // case, or a stale build-time id could make an unset stream look active. Only
  // fall back to VITE_SABLIER_STREAM_ID when the on-chain read is unavailable
  // (still loading or failed).
  const streamerCall = streamerReads.data?.[0];
  const onChainIdReadable = streamerCall?.status === "success";
  const onChainStreamId = streamerCall?.result as bigint | undefined;
  const resolvedId: bigint | undefined = onChainIdReadable
    ? (onChainStreamId ?? 0n)
    : SABLIER_STREAM_ID
      ? BigInt(SABLIER_STREAM_ID)
      : undefined;

  // Step 2: read live stream metrics from Sablier Flow for that id. Only query a
  // real (non-zero) stream id — a 0 id means no stream is set.
  const hasStreamId = resolvedId !== undefined && resolvedId > 0n;
  const flowReads = useReadContracts({
    allowFailure: true,
    contracts:
      enabled && hasStreamId
        ? [
            {
              address: SABLIER_FLOW_ADDRESS,
              abi: sablierFlowAbi,
              functionName: "withdrawableAmountOf",
              args: [resolvedId!],
              chainId: MAINNET_CHAIN_ID,
            },
            {
              address: SABLIER_FLOW_ADDRESS,
              abi: sablierFlowAbi,
              functionName: "getRatePerSecond",
              args: [resolvedId!],
              chainId: MAINNET_CHAIN_ID,
            },
            {
              address: SABLIER_FLOW_ADDRESS,
              abi: sablierFlowAbi,
              functionName: "isPaused",
              args: [resolvedId!],
              chainId: MAINNET_CHAIN_ID,
            },
          ]
        : [],
    query: { enabled: enabled && hasStreamId, refetchInterval: 30_000 },
  });

  return useMemo<StreamStatus>(() => {
    if (!enabled) {
      return {
        configured: false,
        isLoading: false,
        hasStream: false,
        streamId: undefined,
        withdrawable: 0,
        ratePerSec: 0,
        paused: false,
      };
    }
    const d = flowReads.data;
    const withdrawable = toNumber(d?.[0]?.result as bigint | undefined);
    const ratePerSec = toNumber(d?.[1]?.result as bigint | undefined);
    const paused = (d?.[2]?.result as boolean | undefined) ?? false;

    return {
      configured: true,
      isLoading: streamerReads.isLoading || flowReads.isLoading,
      hasStream: hasStreamId,
      streamId:
        hasStreamId && resolvedId !== undefined
          ? resolvedId.toString()
          : undefined,
      withdrawable,
      ratePerSec,
      paused,
    };
  }, [
    enabled,
    hasStreamId,
    resolvedId,
    streamerReads.isLoading,
    flowReads.data,
    flowReads.isLoading,
  ]);
}
