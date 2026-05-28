import { useMemo } from "react";
import { useAccount, useReadContracts } from "wagmi";
import { formatUnits } from "viem";
import {
  STAKING_ADDRESS,
  TOKEN_DECIMALS,
  SECONDS_PER_YEAR,
  stakingAbi,
} from "@/lib/contracts";

export type StakingStats = {
  isLive: boolean;          // true if reading from a real deployed contract
  isLoading: boolean;
  tvl: number;              // tokens (human-readable)
  apr: number;              // % per year
  stakerCount: number;
  yourStake: number;        // tokens (human-readable)
};

const toNumber = (v: unknown, decimals = TOKEN_DECIMALS) =>
  typeof v === "bigint" ? Number(formatUnits(v, decimals)) : 0;

/**
 * Reads TVL, APR, stakers, and the connected user's stake from the on-chain
 * LosersStaking contract. When the contract address isn't configured yet,
 * returns isLive=false so callers can fall back to placeholder UI.
 */
export function useStakingStats(): StakingStats {
  const { address } = useAccount();
  const enabled = !!STAKING_ADDRESS;

  const reads = useReadContracts({
    allowFailure: true,
    contracts: enabled
      ? [
          { address: STAKING_ADDRESS, abi: stakingAbi, functionName: "totalPrincipal" },
          { address: STAKING_ADDRESS, abi: stakingAbi, functionName: "rewardRate" },
          { address: STAKING_ADDRESS, abi: stakingAbi, functionName: "periodFinish" },
          { address: STAKING_ADDRESS, abi: stakingAbi, functionName: "stakerCount" },
          {
            address: STAKING_ADDRESS,
            abi: stakingAbi,
            functionName: "balances",
            args: [address ?? "0x0000000000000000000000000000000000000000"],
          },
        ]
      : [],
    query: {
      enabled,
      refetchInterval: 15_000,
      refetchOnWindowFocus: true,
    },
  });

  return useMemo<StakingStats>(() => {
    if (!enabled) {
      return { isLive: false, isLoading: false, tvl: 0, apr: 0, stakerCount: 0, yourStake: 0 };
    }
    const data = reads.data;
    const totalPrincipalRaw = data?.[0]?.result as bigint | undefined;
    const rewardRateRaw = data?.[1]?.result as bigint | undefined;
    const periodFinishRaw = data?.[2]?.result as bigint | undefined;
    const stakerCountRaw = data?.[3]?.result as bigint | undefined;
    const yourStakeRaw = data?.[4]?.result as bigint | undefined;

    const tvl = toNumber(totalPrincipalRaw);
    const rewardRate = toNumber(rewardRateRaw); // tokens/sec
    const periodFinish = typeof periodFinishRaw === "bigint" ? Number(periodFinishRaw) : 0;
    const nowSec = Math.floor(Date.now() / 1000);
    const active = periodFinish > nowSec;
    const apr = active && tvl > 0 ? (rewardRate * SECONDS_PER_YEAR * 100) / tvl : 0;

    return {
      isLive: true,
      isLoading: reads.isLoading,
      tvl,
      apr,
      stakerCount: typeof stakerCountRaw === "bigint" ? Number(stakerCountRaw) : 0,
      yourStake: toNumber(yourStakeRaw),
    };
  }, [enabled, reads.data, reads.isLoading]);
}
