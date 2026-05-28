import { useMemo } from "react";
import { useAccount, useReadContracts } from "wagmi";
import { formatUnits } from "viem";
import {
  STAKING_ADDRESS,
  TOKEN_ADDRESS,
  TOKEN_DECIMALS,
  SECONDS_PER_YEAR,
  stakingAbi,
  erc20Abi,
} from "@/lib/contracts";

export type StakingStats = {
  isLive: boolean;          // true if reading from a real deployed contract
  isLoading: boolean;
  refetch: () => void;

  // Global
  tvl: number;              // tokens (human-readable)
  apr: number;              // % per year
  stakerCount: number;
  rewardPoolBalance: number;
  rewardRatePerSec: number; // tokens/sec being streamed (0 if period ended)
  periodFinishSec: number;  // unix seconds; 0 if no active period
  rewardsActive: boolean;   // periodFinishSec > now

  // On-chain config (owner-mutable but capped)
  stakeFeeBps: number;
  withdrawalFeeBps: number;
  teamFeeBps: number;
  cooldownSeconds: number;
  maxStakePerWallet: number;     // hard cap per wallet (active + cooldown), human-readable
  maxStakePerWalletWei: bigint;  // same cap as raw wei for precise checks

  // Per-user (zero when no wallet / not live)
  walletBalance: number;        // user's $LOSERS in their wallet
  walletBalanceWei: bigint;     // raw wei for precise input clamping
  allowance: bigint;            // raw allowance the user has granted the staking contract
  yourStake: number;            // active stake principal
  yourStakeWei: bigint;         // raw wei for cap math
  yourCooldown: number;         // amount in cooldown
  yourCooldownWei: bigint;      // raw wei for cap math
  cooldownEndSec: number;       // unix seconds; 0 if no cooldown
  earned: number;               // claimable rewards
};

const ZERO_ADDR = "0x0000000000000000000000000000000000000000" as const;

const toNumber = (v: unknown, decimals = TOKEN_DECIMALS) =>
  typeof v === "bigint" ? Number(formatUnits(v, decimals)) : 0;

/**
 * Reads global staking stats, on-chain config (fees/cooldown), and the connected
 * user's position from the deployed LosersStaking + $LOSERS token contracts.
 * Returns isLive=false when the staking address isn't configured so callers can
 * fall back to placeholder UI.
 */
export function useStakingStats(): StakingStats {
  const { address } = useAccount();
  const stakingAddr = STAKING_ADDRESS;
  const enabled = !!stakingAddr;
  const userAddr = (address ?? ZERO_ADDR) as `0x${string}`;

  const reads = useReadContracts({
    allowFailure: true,
    contracts: stakingAddr
      ? [
          // 0..4 — global stats
          { address: stakingAddr, abi: stakingAbi, functionName: "totalPrincipal" },
          { address: stakingAddr, abi: stakingAbi, functionName: "rewardRate" },
          { address: stakingAddr, abi: stakingAbi, functionName: "periodFinish" },
          { address: stakingAddr, abi: stakingAbi, functionName: "stakerCount" },
          { address: stakingAddr, abi: stakingAbi, functionName: "rewardPoolBalance" },
          // 5..8 — config
          { address: stakingAddr, abi: stakingAbi, functionName: "stakeFee" },
          { address: stakingAddr, abi: stakingAbi, functionName: "withdrawalFee" },
          { address: stakingAddr, abi: stakingAbi, functionName: "teamFee" },
          { address: stakingAddr, abi: stakingAbi, functionName: "cooldownPeriod" },
          { address: stakingAddr, abi: stakingAbi, functionName: "maxStakePerWallet" },
          // 10..15 — user-specific (token + staking)
          { address: TOKEN_ADDRESS, abi: erc20Abi, functionName: "balanceOf", args: [userAddr] },
          { address: TOKEN_ADDRESS, abi: erc20Abi, functionName: "allowance", args: [userAddr, stakingAddr] },
          { address: stakingAddr, abi: stakingAbi, functionName: "balances", args: [userAddr] },
          { address: stakingAddr, abi: stakingAbi, functionName: "cooldownBalances", args: [userAddr] },
          { address: stakingAddr, abi: stakingAbi, functionName: "cooldownEndTime", args: [userAddr] },
          { address: stakingAddr, abi: stakingAbi, functionName: "earned", args: [userAddr] },
        ]
      : [],
    query: {
      enabled,
      refetchInterval: 15_000,
      refetchOnWindowFocus: true,
    },
  });

  return useMemo<StakingStats>(() => {
    const refetch = () => { void reads.refetch(); };
    if (!enabled) {
      return {
        isLive: false, isLoading: false, refetch,
        tvl: 0, apr: 0, stakerCount: 0, rewardPoolBalance: 0,
        stakeFeeBps: 0, withdrawalFeeBps: 0, teamFeeBps: 0, cooldownSeconds: 0,
        maxStakePerWallet: 5_000_000,
        maxStakePerWalletWei: 5_000_000n * 10n ** BigInt(TOKEN_DECIMALS),
        walletBalance: 0, walletBalanceWei: 0n, allowance: 0n,
        yourStake: 0, yourStakeWei: 0n,
        yourCooldown: 0, yourCooldownWei: 0n,
        cooldownEndSec: 0, earned: 0,
        rewardRatePerSec: 0, periodFinishSec: 0, rewardsActive: false,
      };
    }
    const d = reads.data;
    const get = <T = bigint>(i: number) => d?.[i]?.result as T | undefined;
    const bn = (i: number) => get<bigint>(i);
    const num = (i: number) => {
      const v = bn(i);
      return typeof v === "bigint" ? Number(v) : 0;
    };

    const tvl = toNumber(bn(0));
    const rewardRate = toNumber(bn(1)); // tokens/sec
    const periodFinish = num(2);
    const nowSec = Math.floor(Date.now() / 1000);
    const active = periodFinish > nowSec;
    const apr = active && tvl > 0 ? (rewardRate * SECONDS_PER_YEAR * 100) / tvl : 0;

    return {
      isLive: true,
      isLoading: reads.isLoading,
      refetch,

      tvl,
      apr,
      stakerCount: num(3),
      rewardPoolBalance: toNumber(bn(4)),
      rewardRatePerSec: active ? rewardRate : 0,
      periodFinishSec: periodFinish,
      rewardsActive: active,

      stakeFeeBps: num(5),
      withdrawalFeeBps: num(6),
      teamFeeBps: num(7),
      cooldownSeconds: num(8),
      maxStakePerWallet: toNumber(bn(9)),
      maxStakePerWalletWei: bn(9) ?? 5_000_000n * 10n ** BigInt(TOKEN_DECIMALS),

      walletBalance: toNumber(bn(10)),
      walletBalanceWei: bn(10) ?? 0n,
      allowance: bn(11) ?? 0n,
      yourStake: toNumber(bn(12)),
      yourStakeWei: bn(12) ?? 0n,
      yourCooldown: toNumber(bn(13)),
      yourCooldownWei: bn(13) ?? 0n,
      cooldownEndSec: num(14),
      earned: toNumber(bn(15)),
    };
  }, [enabled, reads.data, reads.isLoading, reads.refetch]);
}
