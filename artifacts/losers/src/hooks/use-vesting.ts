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
  VESTING_ADDRESS,
  TOKEN_ADDRESS,
  TOKEN_DECIMALS,
  vestingAbi,
  erc20Abi,
} from "@/lib/contracts";
import { useToast } from "@/hooks/use-toast";

const ZERO_ADDR = "0x0000000000000000000000000000000000000000" as const;
const ADDR_RE = /^0x[0-9a-fA-F]{40}$/;
const REQUIRED_CHAIN_ID = 143; // Monad mainnet

const toNum = (v: unknown, decimals = TOKEN_DECIMALS) =>
  typeof v === "bigint" ? Number(formatUnits(v, decimals)) : 0;

// ---------------------------------------------------------------------------
// Global vesting stats + the connected user's allowance/balance
// ---------------------------------------------------------------------------

export type VestingGlobal = {
  isLive: boolean;
  isLoading: boolean;
  schedulesCount: number;
  activeSchedules: number;
  totalReleased: number; // count of fully-released schedules
  totalFeesCollected: number; // $LOSERS
  losersBalance: number;
  losersBalanceWei: bigint;
  losersAllowanceWei: bigint; // user's $LOSERS allowance to the vesting contract
  refetch: () => void;
};

export function useVestingGlobal() {
  const { address } = useAccount();
  const vesting = VESTING_ADDRESS;
  const enabled = !!vesting;
  const userAddr = (address ?? ZERO_ADDR) as `0x${string}`;

  const globals = useReadContracts({
    allowFailure: true,
    contracts: vesting
      ? [
          { address: vesting, abi: vestingAbi, functionName: "schedulesCount" },
          { address: vesting, abi: vestingAbi, functionName: "activeSchedules" },
          { address: vesting, abi: vestingAbi, functionName: "totalReleased" },
          { address: vesting, abi: vestingAbi, functionName: "totalFeesCollected" },
          { address: TOKEN_ADDRESS, abi: erc20Abi, functionName: "balanceOf", args: [userAddr] },
          { address: TOKEN_ADDRESS, abi: erc20Abi, functionName: "allowance", args: [userAddr, vesting ?? ZERO_ADDR] },
        ]
      : [],
    query: { enabled, refetchInterval: 15_000 },
  });

  return useMemo<VestingGlobal>(() => {
    const d = globals.data;
    const bn = (i: number) => d?.[i]?.result as bigint | undefined;
    return {
      isLive: enabled,
      isLoading: globals.isLoading,
      schedulesCount: Number(bn(0) ?? 0n),
      activeSchedules: Number(bn(1) ?? 0n),
      totalReleased: Number(bn(2) ?? 0n),
      totalFeesCollected: toNum(bn(3)),
      losersBalance: toNum(bn(4)),
      losersBalanceWei: bn(4) ?? 0n,
      losersAllowanceWei: bn(5) ?? 0n,
      refetch: () => void globals.refetch(),
    };
  }, [globals.data, globals.isLoading, globals.refetch, enabled]);
}

// ---------------------------------------------------------------------------
// A single vesting schedule (decoded) + per-schedule live releasable amount
// ---------------------------------------------------------------------------

export type VestingSchedule = {
  id: number;
  token: `0x${string}`;
  creator: `0x${string}`;
  beneficiary: `0x${string}`;
  total: bigint;
  released: bigint;
  start: number;
  cliff: number;
  end: number;
  createdAt: number;
  feePaid: bigint;
  releasable: bigint;
};

type RawSchedule = {
  token: `0x${string}`;
  creator: `0x${string}`;
  beneficiary: `0x${string}`;
  total: bigint;
  released: bigint;
  start: bigint;
  cliff: bigint;
  end: bigint;
  createdAt: bigint;
  feePaid: bigint;
};

function decode(id: number, raw: RawSchedule, releasable: bigint): VestingSchedule {
  return {
    id,
    token: raw.token,
    creator: raw.creator,
    beneficiary: raw.beneficiary,
    total: raw.total,
    released: raw.released,
    start: Number(raw.start),
    cliff: Number(raw.cliff),
    end: Number(raw.end),
    createdAt: Number(raw.createdAt),
    feePaid: raw.feePaid,
    releasable,
  };
}

// Internal: load the connected wallet's schedules via one of the address-indexed
// id lists (`beneficiaryScheduleIds` for claimable grants, `creatorScheduleIds`
// for grants the wallet created), then hydrate each schedule + live releasable.
function useVestingByRole(role: "beneficiaryScheduleIds" | "creatorScheduleIds") {
  const { address } = useAccount();
  const vesting = VESTING_ADDRESS;
  const enabled = !!vesting && !!address;
  const userAddr = (address ?? ZERO_ADDR) as `0x${string}`;

  const idsRead = useReadContract({
    address: vesting,
    abi: vestingAbi,
    functionName: role,
    args: [userAddr],
    query: { enabled, refetchInterval: 15_000 },
  });

  const ids = useMemo<bigint[]>(
    () => (Array.isArray(idsRead.data) ? [...(idsRead.data as bigint[])] : []),
    [idsRead.data],
  );

  const reads = useReadContracts({
    allowFailure: true,
    contracts:
      vesting && ids.length > 0
        ? ids.flatMap((id) => [
            { address: vesting, abi: vestingAbi, functionName: "getSchedule", args: [id] } as const,
            { address: vesting, abi: vestingAbi, functionName: "releasable", args: [id] } as const,
          ])
        : [],
    query: { enabled: !!vesting && ids.length > 0, refetchInterval: 15_000 },
  });

  const schedules = useMemo<VestingSchedule[]>(() => {
    const d = reads.data;
    if (!d) return [];
    const out: VestingSchedule[] = [];
    for (let i = 0; i < ids.length; i++) {
      const raw = d[i * 2]?.result as RawSchedule | undefined;
      const releasable = (d[i * 2 + 1]?.result as bigint | undefined) ?? 0n;
      if (!raw) continue;
      out.push(decode(Number(ids[i]), raw, releasable));
    }
    return out.sort((a, b) => {
      const aDone = a.released >= a.total;
      const bDone = b.released >= b.total;
      if (aDone !== bDone) return aDone ? 1 : -1;
      return a.end - b.end;
    });
  }, [reads.data, ids]);

  const refetch = useCallback(() => {
    void idsRead.refetch();
    void reads.refetch();
  }, [idsRead, reads]);

  return { schedules, isLoading: idsRead.isLoading || reads.isLoading, refetch };
}

// The schedules where the connected wallet is the beneficiary (what they can claim).
export function useMyVesting() {
  return useVestingByRole("beneficiaryScheduleIds");
}

// The schedules the connected wallet created (its outgoing grants).
export function useMyCreatedVesting() {
  return useVestingByRole("creatorScheduleIds");
}

// The full public directory of schedules, read on-chain in pages of `pageSize`.
export function useAllVesting(page = 0, pageSize = 25) {
  const vesting = VESTING_ADDRESS;
  const enabled = !!vesting;
  const offset = page * pageSize;

  const countRead = useReadContract({
    address: vesting,
    abi: vestingAbi,
    functionName: "schedulesCount",
    query: { enabled, refetchInterval: 30_000 },
  });
  const total = Number((countRead.data as bigint | undefined) ?? 0n);

  const pageRead = useReadContract({
    address: vesting,
    abi: vestingAbi,
    functionName: "getSchedules",
    args: [BigInt(offset), BigInt(pageSize)],
    query: { enabled: enabled && total > 0, refetchInterval: 30_000 },
  });

  const rawList = useMemo<RawSchedule[]>(
    () => (Array.isArray(pageRead.data) ? (pageRead.data as RawSchedule[]) : []),
    [pageRead.data],
  );

  const schedules = useMemo<VestingSchedule[]>(
    // Schedule id is the absolute index (offset + position); releasable is
    // recomputed client-side for the directory (cheap, avoids N extra reads).
    () => rawList.map((raw, i) => decode(offset + i, raw, computeReleasable(raw))),
    [rawList, offset],
  );

  const refetch = useCallback(() => {
    void countRead.refetch();
    void pageRead.refetch();
  }, [countRead, pageRead]);

  return {
    schedules,
    total,
    pageSize,
    page,
    pageCount: pageSize > 0 ? Math.ceil(total / pageSize) : 0,
    isLoading: countRead.isLoading || pageRead.isLoading,
    refetch,
  };
}

// Client-side mirror of the contract's vesting math, for the directory view.
function computeReleasable(raw: RawSchedule): bigint {
  const now = BigInt(Math.floor(Date.now() / 1000));
  let vested: bigint;
  if (now < raw.cliff) vested = 0n;
  else if (now >= raw.end) vested = raw.total;
  else {
    const elapsed = now - raw.start;
    const duration = raw.end - raw.start;
    vested = duration > 0n ? (raw.total * elapsed) / duration : raw.total;
  }
  const r = vested - raw.released;
  return r > 0n ? r : 0n;
}

// Fetch decimals + symbol for a set of distinct token addresses (for display).
export type TokenMeta = { symbol: string; decimals: number };

export function useTokenMetaMap(tokenAddresses: string[]) {
  const distinct = useMemo(() => {
    const seen = new Set<string>();
    for (const a of tokenAddresses) {
      const lower = a.toLowerCase();
      if (ADDR_RE.test(a)) seen.add(lower);
    }
    return [...seen];
  }, [tokenAddresses]);

  const reads = useReadContracts({
    allowFailure: true,
    contracts: distinct.flatMap((t) => [
      { address: t as `0x${string}`, abi: erc20Abi, functionName: "symbol" } as const,
      { address: t as `0x${string}`, abi: erc20Abi, functionName: "decimals" } as const,
    ]),
    query: { enabled: distinct.length > 0 },
  });

  return useMemo(() => {
    const m = new Map<string, TokenMeta>();
    distinct.forEach((t, i) => {
      const symbol = (reads.data?.[i * 2]?.result as string | undefined) ?? "";
      const decimals = (reads.data?.[i * 2 + 1]?.result as number | undefined) ?? 18;
      m.set(t, { symbol, decimals });
    });
    return m;
  }, [distinct, reads.data]);
}

// ---------------------------------------------------------------------------
// Reads for the token the user wants to vest (decimals / symbol / balance / allowance)
// ---------------------------------------------------------------------------

export type VestTokenInfo = {
  valid: boolean;
  isLoading: boolean;
  decimals: number;
  symbol: string | null;
  balanceWei: bigint;
  balance: number;
  allowanceWei: bigint;
};

export function useVestTokenInfo(tokenAddress?: string): VestTokenInfo {
  const { address } = useAccount();
  const normalized = (tokenAddress?.trim() ?? "") as string;
  const valid = ADDR_RE.test(normalized) && !!VESTING_ADDRESS;
  const token = (valid ? (normalized as `0x${string}`) : ZERO_ADDR) as `0x${string}`;
  const userAddr = (address ?? ZERO_ADDR) as `0x${string}`;

  const reads = useReadContracts({
    allowFailure: true,
    contracts: valid
      ? [
          { address: token, abi: erc20Abi, functionName: "decimals" },
          { address: token, abi: erc20Abi, functionName: "symbol" },
          { address: token, abi: erc20Abi, functionName: "balanceOf", args: [userAddr] },
          { address: token, abi: erc20Abi, functionName: "allowance", args: [userAddr, VESTING_ADDRESS ?? ZERO_ADDR] },
        ]
      : [],
    query: { enabled: valid, refetchInterval: 15_000 },
  });

  return useMemo<VestTokenInfo>(() => {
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
// Write actions (approve token / approve $LOSERS / create vesting / release)
// ---------------------------------------------------------------------------

type ActionKind = "approveToken" | "approveLosers" | "createVesting" | "release";

const ACTION_LABEL: Record<ActionKind, { pending: string; ok: string }> = {
  approveToken: { pending: "Approval submitted", ok: "Token approved" },
  approveLosers: { pending: "Approval submitted", ok: "$LOSERS fee approved" },
  createVesting: { pending: "Vesting submitted", ok: "Vesting schedule created" },
  release: { pending: "Release submitted", ok: "Tokens released" },
};

export function useVestingActions(onConfirmed?: () => void) {
  const { toast } = useToast();
  const { address } = useAccount();
  const chainId = useChainId();
  const { switchChainAsync } = useSwitchChain();

  const [pending, setPending] = useState<ActionKind | null>(null);
  const lastSeenHash = useRef<`0x${string}` | undefined>(undefined);

  const { writeContractAsync, data: hash, reset } = useWriteContract();
  const { isLoading: isConfirming, isSuccess, isError, error: receiptError } =
    useWaitForTransactionReceipt({ hash });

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
        description: receiptError?.message?.slice(0, 160) ?? "Reverted on-chain.",
        variant: "destructive",
      });
    }
    setPending(null);
    reset();
  }, [hash, isSuccess, isError, receiptError, pending, toast, onConfirmed, reset]);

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
    async (kind: ActionKind, writeArgs: Parameters<typeof writeContractAsync>[0]) => {
      if (!VESTING_ADDRESS) {
        toast({ title: "Vesting not configured", variant: "destructive" });
        return;
      }
      if (!address) {
        toast({ title: "Connect a wallet first", variant: "destructive" });
        return;
      }
      if (pending !== null || isConfirming) {
        toast({
          title: "Transaction in progress",
          description: "Wait for the current transaction to confirm before starting another.",
          variant: "destructive",
        });
        return;
      }
      const ok = await ensureChain();
      if (!ok) return;

      setPending(kind);
      try {
        await writeContractAsync(writeArgs);
        toast({ title: ACTION_LABEL[kind].pending, description: "Waiting for confirmation…" });
      } catch (err: unknown) {
        setPending(null);
        const msg = err instanceof Error ? err.message : "Wallet rejected the request.";
        toast({ title: "Transaction not sent", description: msg.slice(0, 160), variant: "destructive" });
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
        args: [VESTING_ADDRESS!, amountWei],
      }),
    [run],
  );

  const approveLosers = useCallback(
    (amountWei: bigint) =>
      run("approveLosers", {
        address: TOKEN_ADDRESS,
        abi: erc20Abi,
        functionName: "approve",
        args: [VESTING_ADDRESS!, amountWei],
      }),
    [run],
  );

  const createVesting = useCallback(
    (
      tokenAddress: `0x${string}`,
      beneficiary: `0x${string}`,
      amountWei: bigint,
      startTime: bigint,
      cliffSeconds: bigint,
      durationSeconds: bigint,
      feeWei: bigint,
    ) =>
      run("createVesting", {
        address: VESTING_ADDRESS!,
        abi: vestingAbi,
        functionName: "createVesting",
        args: [tokenAddress, beneficiary, amountWei, startTime, cliffSeconds, durationSeconds, feeWei],
      }),
    [run],
  );

  const release = useCallback(
    (scheduleId: number) =>
      run("release", {
        address: VESTING_ADDRESS!,
        abi: vestingAbi,
        functionName: "release",
        args: [BigInt(scheduleId)],
      }),
    [run],
  );

  return {
    approveToken,
    approveLosers,
    createVesting,
    release,
    pending,
    isConfirming,
    isBusy: pending !== null || isConfirming,
    onCorrectChain: chainId === REQUIRED_CHAIN_ID,
  };
}
