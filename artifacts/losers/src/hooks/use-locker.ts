import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  useAccount,
  useChainId,
  useReadContract,
  useReadContracts,
  useSwitchChain,
  useWriteContract,
  useWaitForTransactionReceipt,
} from "wagmi";
import { formatUnits } from "viem";
import {
  LOCKER_ADDRESS,
  LOCKER_V1_ADDRESS,
  TOKEN_ADDRESS,
  TOKEN_DECIMALS,
  MAINNET_CHAIN_ID,
  lockerAbi,
  erc20Abi,
} from "@/lib/contracts";
import { useToast } from "@/hooks/use-toast";

const ZERO_ADDR = "0x0000000000000000000000000000000000000000" as const;
const ADDR_RE = /^0x[0-9a-fA-F]{40}$/;
const REQUIRED_CHAIN_ID = MAINNET_CHAIN_ID; // Monad mainnet

const toNum = (v: unknown, decimals = TOKEN_DECIMALS) =>
  typeof v === "bigint" ? Number(formatUnits(v, decimals)) : 0;

// ---------------------------------------------------------------------------
// Global locker stats + the connected user's locks
// ---------------------------------------------------------------------------

export type LockerGlobal = {
  isLive: boolean;
  isLoading: boolean;
  locksCount: number;
  activeLocks: number;
  totalFeesCollected: number; // $LOSERS
  totalRewardsPaid: number; // $LOSERS
  rewardReserve: number; // $LOSERS available to pay rewards
  losersBalance: number; // user's $LOSERS wallet balance
  losersBalanceWei: bigint;
  losersAllowanceWei: bigint; // user's $LOSERS allowance to the locker
  refetch: () => void;
};

export type UserLock = {
  id: number;
  // Which locker this lock lives in (active v2 or legacy v1) and its address, so
  // unlock/early-unlock can target the right contract. Lock ids are per-contract
  // and overlap across versions, so always key UI rows by version + id.
  version: 1 | 2;
  locker: `0x${string}`;
  token: `0x${string}`;
  amount: bigint;
  createdAt: number;
  unlockTime: number;
  durationDays: number;
  feePaid: bigint;
  rewardEarned: bigint;
  withdrawn: boolean;
  isUnlockable: boolean;
};

type RawLock = {
  token: `0x${string}`;
  owner: `0x${string}`;
  amount: bigint;
  createdAt: bigint;
  unlockTime: bigint;
  durationDays: number;
  feePaid: bigint;
  rewardEarned: bigint;
  withdrawn: boolean;
};

export function useLockerData() {
  const { address } = useAccount();
  const locker = LOCKER_ADDRESS; // active (v2) locker
  const enabled = !!locker;
  const userAddr = (address ?? ZERO_ADDR) as `0x${string}`;

  // Pin reads to mainnet (where the locker lives) so disconnected visitors or
  // wallets on another chain don't read an empty address and show zeros.
  const lck = {
    address: locker!,
    abi: lockerAbi,
    chainId: MAINNET_CHAIN_ID,
  } as const;
  const tok = {
    address: TOKEN_ADDRESS,
    abi: erc20Abi,
    chainId: MAINNET_CHAIN_ID,
  } as const;

  // Global stats and the create-lock allowance always reflect the ACTIVE (v2)
  // locker — that's where new locks are created and rewards live.
  const globals = useReadContracts({
    allowFailure: true,
    contracts: locker
      ? [
          { ...lck, functionName: "locksCount" },
          { ...lck, functionName: "activeLocks" },
          { ...lck, functionName: "totalFeesCollected" },
          { ...lck, functionName: "totalRewardsPaid" },
          { ...lck, functionName: "rewardReserve" },
          { ...tok, functionName: "balanceOf", args: [userAddr] },
          {
            ...tok,
            functionName: "allowance",
            args: [userAddr, locker ?? ZERO_ADDR],
          },
        ]
      : [],
    query: { enabled, refetchInterval: 15_000 },
  });

  // The user's locks come from BOTH the active (v2) and legacy (v1) lockers, so
  // holders can still see and unlock pre-existing v1 locks. v2 is listed first so
  // it sorts/displays ahead of legacy locks.
  const lockerList = useMemo<
    { address: `0x${string}`; version: 1 | 2 }[]
  >(() => {
    const arr: { address: `0x${string}`; version: 1 | 2 }[] = [];
    if (LOCKER_ADDRESS) arr.push({ address: LOCKER_ADDRESS, version: 2 });
    if (LOCKER_V1_ADDRESS) arr.push({ address: LOCKER_V1_ADDRESS, version: 1 });
    return arr;
  }, []);

  const lockIdsRead = useReadContracts({
    allowFailure: true,
    contracts: lockerList.map(
      (l) =>
        ({
          address: l.address,
          abi: lockerAbi,
          chainId: MAINNET_CHAIN_ID,
          functionName: "userLockIds",
          args: [userAddr],
        }) as const,
    ),
    query: {
      enabled: enabled && !!address && lockerList.length > 0,
      refetchInterval: 15_000,
    },
  });

  // Flatten every (locker, version, id) the user owns across both contracts.
  const entries = useMemo<
    { locker: `0x${string}`; version: 1 | 2; id: bigint }[]
  >(() => {
    const d = lockIdsRead.data;
    if (!d) return [];
    const out: { locker: `0x${string}`; version: 1 | 2; id: bigint }[] = [];
    lockerList.forEach((l, i) => {
      const ids = d[i]?.result as bigint[] | undefined;
      if (Array.isArray(ids))
        for (const id of ids)
          out.push({ locker: l.address, version: l.version, id });
    });
    return out;
  }, [lockIdsRead.data, lockerList]);

  const lockReads = useReadContracts({
    allowFailure: true,
    contracts: entries.flatMap((e) => [
      {
        address: e.locker,
        abi: lockerAbi,
        chainId: MAINNET_CHAIN_ID,
        functionName: "getLock",
        args: [e.id],
      } as const,
      {
        address: e.locker,
        abi: lockerAbi,
        chainId: MAINNET_CHAIN_ID,
        functionName: "isUnlockable",
        args: [e.id],
      } as const,
    ]),
    query: { enabled: enabled && entries.length > 0, refetchInterval: 15_000 },
  });

  const global = useMemo<LockerGlobal>(() => {
    const d = globals.data;
    const bn = (i: number) => d?.[i]?.result as bigint | undefined;
    const refetch = () => {
      void globals.refetch();
      void lockIdsRead.refetch();
      void lockReads.refetch();
    };
    return {
      isLive: enabled,
      isLoading: globals.isLoading,
      locksCount: Number(bn(0) ?? 0n),
      activeLocks: Number(bn(1) ?? 0n),
      totalFeesCollected: toNum(bn(2)),
      totalRewardsPaid: toNum(bn(3)),
      rewardReserve: toNum(bn(4)),
      losersBalance: toNum(bn(5)),
      losersBalanceWei: bn(5) ?? 0n,
      losersAllowanceWei: bn(6) ?? 0n,
      refetch,
    };
  }, [
    globals.data,
    globals.isLoading,
    globals.refetch,
    lockIdsRead.refetch,
    lockReads.refetch,
    enabled,
  ]);

  const locks = useMemo<UserLock[]>(() => {
    const d = lockReads.data;
    if (!d) return [];
    const out: UserLock[] = [];
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const raw = d[i * 2]?.result as RawLock | undefined;
      const unlockable = d[i * 2 + 1]?.result as boolean | undefined;
      if (!raw) continue;
      out.push({
        id: Number(e.id),
        version: e.version,
        locker: e.locker,
        token: raw.token,
        amount: raw.amount,
        createdAt: Number(raw.createdAt),
        unlockTime: Number(raw.unlockTime),
        durationDays: Number(raw.durationDays),
        feePaid: raw.feePaid,
        rewardEarned: raw.rewardEarned,
        withdrawn: raw.withdrawn,
        isUnlockable: !!unlockable,
      });
    }
    // Active first, then by soonest unlock.
    return out.sort((a, b) => {
      if (a.withdrawn !== b.withdrawn) return a.withdrawn ? 1 : -1;
      return a.unlockTime - b.unlockTime;
    });
  }, [lockReads.data, entries]);

  return {
    global,
    locks,
    locksLoading: lockReads.isLoading || lockIdsRead.isLoading,
  };
}

// ---------------------------------------------------------------------------
// Reads for the token the user wants to lock (decimals / symbol / balance / allowance)
// ---------------------------------------------------------------------------

export type TokenInfo = {
  valid: boolean;
  isLoading: boolean;
  decimals: number;
  symbol: string | null;
  balanceWei: bigint;
  balance: number;
  allowanceWei: bigint;
};

export function useLockTokenInfo(tokenAddress?: string): TokenInfo {
  const { address } = useAccount();
  const normalized = (tokenAddress?.trim() ?? "") as string;
  const valid = ADDR_RE.test(normalized) && !!LOCKER_ADDRESS;
  const token = (
    valid ? (normalized as `0x${string}`) : ZERO_ADDR
  ) as `0x${string}`;
  const userAddr = (address ?? ZERO_ADDR) as `0x${string}`;

  const tok = {
    address: token,
    abi: erc20Abi,
    chainId: MAINNET_CHAIN_ID,
  } as const;

  const reads = useReadContracts({
    allowFailure: true,
    contracts: valid
      ? [
          { ...tok, functionName: "decimals" },
          { ...tok, functionName: "symbol" },
          { ...tok, functionName: "balanceOf", args: [userAddr] },
          {
            ...tok,
            functionName: "allowance",
            args: [userAddr, LOCKER_ADDRESS ?? ZERO_ADDR],
          },
        ]
      : [],
    query: { enabled: valid, refetchInterval: 15_000 },
  });

  return useMemo<TokenInfo>(() => {
    const d = reads.data;
    const decimalsRaw = d?.[0]?.result as number | undefined;
    const decimals = typeof decimalsRaw === "number" ? decimalsRaw : 18;
    const symbol = (d?.[1]?.result as string | undefined) ?? null;
    const balanceWei = (d?.[2]?.result as bigint | undefined) ?? 0n;
    const allowanceWei = (d?.[3]?.result as bigint | undefined) ?? 0n;
    return {
      valid,
      isLoading: valid && reads.isLoading,
      decimals,
      symbol,
      balanceWei,
      balance: Number(formatUnits(balanceWei, decimals)),
      allowanceWei,
    };
  }, [reads.data, reads.isLoading, valid]);
}

// ---------------------------------------------------------------------------
// Write actions (approve token / approve $LOSERS / create lock / unlock)
// ---------------------------------------------------------------------------

type ActionKind =
  | "approveToken"
  | "approveLosers"
  | "createLock"
  | "unlock"
  | "earlyUnlock";

const ACTION_LABEL: Record<ActionKind, { pending: string; ok: string }> = {
  approveToken: { pending: "Approval submitted", ok: "Token approved" },
  approveLosers: { pending: "Approval submitted", ok: "$LOSERS fee approved" },
  createLock: { pending: "Lock submitted", ok: "Tokens locked" },
  unlock: { pending: "Unlock submitted", ok: "Tokens unlocked" },
  earlyUnlock: {
    pending: "Early unlock submitted",
    ok: "Unlocked early — penalty applied",
  },
};

export function useLockerActions(onConfirmed?: () => void) {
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

  const run = useCallback(
    async (
      kind: ActionKind,
      writeArgs: Parameters<typeof writeContractAsync>[0],
    ) => {
      if (!LOCKER_ADDRESS) {
        toast({ title: "Locker not configured", variant: "destructive" });
        return;
      }
      if (!address) {
        toast({ title: "Connect a wallet first", variant: "destructive" });
        return;
      }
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

  const approveToken = useCallback(
    (tokenAddress: `0x${string}`, amountWei: bigint) =>
      run("approveToken", {
        address: tokenAddress,
        abi: erc20Abi,
        functionName: "approve",
        args: [LOCKER_ADDRESS!, amountWei],
      }),
    [run],
  );

  const approveLosers = useCallback(
    (amountWei: bigint) =>
      run("approveLosers", {
        address: TOKEN_ADDRESS,
        abi: erc20Abi,
        functionName: "approve",
        args: [LOCKER_ADDRESS!, amountWei],
      }),
    [run],
  );

  const createLock = useCallback(
    (
      tokenAddress: `0x${string}`,
      amountWei: bigint,
      durationDays: number,
      feeWei: bigint,
    ) =>
      run("createLock", {
        address: LOCKER_ADDRESS!,
        abi: lockerAbi,
        functionName: "createLock",
        args: [tokenAddress, amountWei, durationDays, feeWei],
      }),
    [run],
  );

  // Unlock targets the lock's OWN contract (legacy v1 or active v2), since lock
  // ids are per-contract. Defaults to the active locker when omitted.
  const unlock = useCallback(
    (lockId: number, lockerAddress: `0x${string}` = LOCKER_ADDRESS!) =>
      run("unlock", {
        address: lockerAddress,
        abi: lockerAbi,
        functionName: "unlock",
        args: [BigInt(lockId)],
      }),
    [run],
  );

  // Early unlock exists only on the active (v2) locker. Pre-maturity exit: the
  // owner forfeits the accrued reward and pays a principal penalty.
  const earlyUnlock = useCallback(
    (lockId: number) =>
      run("earlyUnlock", {
        address: LOCKER_ADDRESS!,
        abi: lockerAbi,
        functionName: "earlyUnlock",
        args: [BigInt(lockId)],
      }),
    [run],
  );

  return {
    approveToken,
    approveLosers,
    createLock,
    unlock,
    earlyUnlock,
    pending,
    isConfirming,
    isBusy: pending !== null || isConfirming,
    onCorrectChain: chainId === REQUIRED_CHAIN_ID,
  };
}
