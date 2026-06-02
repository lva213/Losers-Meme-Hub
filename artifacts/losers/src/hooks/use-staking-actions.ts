import { useCallback, useEffect, useRef, useState } from "react";
import { parseUnits, maxUint256 } from "viem";
import {
  useAccount,
  useChainId,
  useSwitchChain,
  useWriteContract,
  useWaitForTransactionReceipt,
} from "wagmi";
import {
  STAKING_ADDRESS,
  TOKEN_ADDRESS,
  TOKEN_DECIMALS,
  stakingAbi,
  erc20Abi,
  MAINNET_CHAIN_ID,
} from "@/lib/contracts";
import { useToast } from "@/hooks/use-toast";

type ActionKind =
  | "approve"
  | "stake"
  | "startCooldown"
  | "withdraw"
  | "getReward";

const ACTION_LABEL: Record<ActionKind, { pending: string; ok: string }> = {
  approve: { pending: "Approval submitted", ok: "Approval confirmed" },
  stake: { pending: "Stake submitted", ok: "Stake confirmed" },
  startCooldown: { pending: "Cooldown submitted", ok: "Cooldown started" },
  withdraw: { pending: "Withdraw submitted", ok: "Withdraw confirmed" },
  getReward: { pending: "Claim submitted", ok: "Rewards claimed" },
};

// Monad mainnet
const REQUIRED_CHAIN_ID = MAINNET_CHAIN_ID;

/**
 * Wraps wagmi's write + receipt hooks to expose ergonomic helpers for the
 * staking flow. Tracks which action is in flight so callers can disable the
 * right buttons. Calls `onConfirmed` after each tx settles so the consumer
 * can refetch reads.
 */
export function useStakingActions(onConfirmed?: () => void) {
  const { toast } = useToast();
  const { address } = useAccount();
  const chainId = useChainId();
  const { switchChainAsync } = useSwitchChain();

  const [pending, setPending] = useState<ActionKind | null>(null);
  const lastSeenHash = useRef<`0x${string}` | undefined>(undefined);

  const { writeContractAsync, data: hash, reset } = useWriteContract();
  const {
    isLoading: isConfirming,
    isSuccess,
    isError,
    error: receiptError,
  } = useWaitForTransactionReceipt({ hash });

  // Surface settlement (success or revert) once per tx hash.
  useEffect(() => {
    if (!hash || hash === lastSeenHash.current) return;
    if (!isSuccess && !isError) return;
    lastSeenHash.current = hash;

    if (isSuccess && pending) {
      toast({ title: ACTION_LABEL[pending].ok });
      onConfirmed?.();
    } else if (isError) {
      toast({
        title: "Transaction failed",
        description:
          receiptError?.message?.slice(0, 160) ?? "Reverted on-chain.",
        variant: "destructive",
      });
    }
    setPending(null);
    reset();
  }, [
    hash,
    isSuccess,
    isError,
    receiptError,
    pending,
    toast,
    onConfirmed,
    reset,
  ]);

  const ensureChain = useCallback(async () => {
    if (chainId === REQUIRED_CHAIN_ID) return true;
    try {
      await switchChainAsync({ chainId: REQUIRED_CHAIN_ID });
      return true;
    } catch {
      toast({
        title: "Wrong network",
        description: "Switch your wallet to Monad mainnet to continue.",
        variant: "destructive",
      });
      return false;
    }
  }, [chainId, switchChainAsync, toast]);

  const switchToMonad = useCallback(() => ensureChain(), [ensureChain]);

  // Safely convert a user-entered token amount string to wei. Returns null
  // (and toasts) when the input can't be parsed — avoids throwing from
  // parseUnits on inputs like "1e5" or "0.0000000000000000001".
  const parseAmount = useCallback(
    (amountTokens: string | number): bigint | null => {
      try {
        const s = String(amountTokens).trim();
        if (!s || !/^[0-9]*\.?[0-9]+$/.test(s)) {
          toast({
            title: "Invalid amount",
            description: "Enter a positive number.",
            variant: "destructive",
          });
          return null;
        }
        const wei = parseUnits(s, TOKEN_DECIMALS);
        if (wei <= 0n) {
          toast({
            title: "Invalid amount",
            description: "Amount must be greater than zero.",
            variant: "destructive",
          });
          return null;
        }
        return wei;
      } catch {
        toast({
          title: "Invalid amount",
          description: "Too many decimals or unsupported format.",
          variant: "destructive",
        });
        return null;
      }
    },
    [toast],
  );

  const run = useCallback(
    async (
      kind: ActionKind,
      writeArgs: Parameters<typeof writeContractAsync>[0],
    ) => {
      if (!STAKING_ADDRESS) {
        toast({ title: "Staking not configured", variant: "destructive" });
        return;
      }
      if (!address) {
        toast({ title: "Connect a wallet first", variant: "destructive" });
        return;
      }
      // Inflight guard — never start a second tx while one is pending or
      // awaiting confirmation. Prevents the single hash from being overwritten.
      if (pending !== null || isConfirming) {
        toast({
          title: "Transaction in progress",
          description:
            "Wait for the current transaction to confirm before starting another.",
          variant: "destructive",
        });
        return;
      }
      const ok = await ensureChain();
      if (!ok) return;

      setPending(kind);
      try {
        await writeContractAsync(writeArgs);
        toast({
          title: ACTION_LABEL[kind].pending,
          description: "Waiting for confirmation…",
        });
      } catch (err: unknown) {
        setPending(null);
        const msg =
          err instanceof Error ? err.message : "Wallet rejected the request.";
        toast({
          title: "Transaction not sent",
          description: msg.slice(0, 160),
          variant: "destructive",
        });
      }
    },
    [address, ensureChain, isConfirming, pending, toast, writeContractAsync],
  );

  // === Public helpers ===

  const approve = useCallback(
    (amountTokens: string | number, opts?: { infinite?: boolean }) => {
      // When `infinite` is set we approve max uint256 so the user only ever
      // signs one approval per wallet (then every future stake is a single tx).
      // Otherwise we approve the exact stake amount — safer default for
      // first-timers.
      let amount: bigint;
      if (opts?.infinite) {
        amount = maxUint256;
      } else {
        const parsed = parseAmount(amountTokens);
        if (parsed === null) return;
        amount = parsed;
      }
      return run("approve", {
        address: TOKEN_ADDRESS,
        abi: erc20Abi,
        functionName: "approve",
        args: [STAKING_ADDRESS!, amount],
      });
    },
    [parseAmount, run],
  );

  const stake = useCallback(
    (amountTokens: string | number) => {
      const amount = parseAmount(amountTokens);
      if (amount === null) return;
      return run("stake", {
        address: STAKING_ADDRESS!,
        abi: stakingAbi,
        functionName: "stake",
        args: [amount],
      });
    },
    [parseAmount, run],
  );

  const startCooldown = useCallback(
    (amountTokens: string | number) => {
      const amount = parseAmount(amountTokens);
      if (amount === null) return;
      return run("startCooldown", {
        address: STAKING_ADDRESS!,
        abi: stakingAbi,
        functionName: "startCooldown",
        args: [amount],
      });
    },
    [parseAmount, run],
  );

  const withdraw = useCallback(
    () =>
      run("withdraw", {
        address: STAKING_ADDRESS!,
        abi: stakingAbi,
        functionName: "withdraw",
        args: [],
      }),
    [run],
  );

  const claim = useCallback(
    () =>
      run("getReward", {
        address: STAKING_ADDRESS!,
        abi: stakingAbi,
        functionName: "getReward",
        args: [],
      }),
    [run],
  );

  return {
    approve,
    stake,
    startCooldown,
    withdraw,
    claim,
    switchToMonad,
    pending, // which kind of action is in flight, or null
    isConfirming, // wagmi's receipt-wait state
    isBusy: pending !== null || isConfirming,
    onCorrectChain: chainId === REQUIRED_CHAIN_ID,
  };
}
