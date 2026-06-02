import {
  createWalletClient,
  http,
  formatUnits,
  type Hex,
  type Address,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { logger } from "./lib/logger";
import {
  monadMainnet,
  publicClient,
  withRpcLimit,
  STREAMER_ADDRESS,
  LOCKER_STREAMER_ADDRESS,
  LOCKER_STREAMER_ADDRESS_V1,
  streamerAbi,
  STAKING_ADDRESS,
  stakingReadAbi,
  TOKEN_DECIMALS,
} from "./lib/chain";

// Trustless Sablier -> reward top-up keeper.
//
// Each streamer's poke() is permissionless (anyone can call it) and can only ever
// move funds from its public Sablier stream into the reward pool it forwards to.
// This keeper just pays gas to call poke() on a cadence so funding is automatic —
// the key has NO special authority and can never divert funds.
//
// There are two independent forwarders, each with its OWN Sablier stream:
//   - "staking" — STREAMER_ADDRESS, tops up the staking reward pool.
//   - "locker"  — LOCKER_STREAMER_ADDRESS, tops up the Losers Locker reward reserve.
// Each is poked separately; one being unset or failing never affects the other.
// When no streamer address (or no keeper key) is configured, the keeper stays off.

const RPC_URL = process.env["MONAD_RPC_URL"] ?? "https://rpc.monad.xyz";

// --- Env-var parsers (pure, unit-testable) -----------------------------------
// These are extracted as small pure helpers so the parse/clamp/default rules can
// be exercised deterministically without touching process.env. Each one logs a
// warning and falls back to the default on a missing/malformed/below-floor value
// rather than crashing the server at boot.

/**
 * Parse a millisecond duration env var that is floored at `floorMs` and falls
 * back to `defaultMs` when missing, non-finite, or below the floor.
 */
export function parseFlooredMs(
  raw: string | undefined,
  floorMs: number,
  defaultMs: number,
  name: string,
): number {
  if (!raw) return defaultMs;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < floorMs) {
    logger.warn(
      { raw },
      `${name} invalid (need >= ${floorMs}ms) — using default ${defaultMs}ms.`,
    );
    return defaultMs;
  }
  return Math.floor(n);
}

/**
 * Parse an integer env var that is floored at `floor` and falls back to
 * `defaultVal` when missing, non-finite, or below the floor.
 */
export function parseFlooredInt(
  raw: string | undefined,
  floor: number,
  defaultVal: number,
  name: string,
): number {
  if (!raw) return defaultVal;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < floor) {
    logger.warn(
      { raw },
      `${name} invalid (need >= ${floor}) — using default ${defaultVal}.`,
    );
    return defaultVal;
  }
  return Math.floor(n);
}

/**
 * Parse a non-negative integer (wei) env var. Falls back to 0n when missing,
 * negative, or not a valid integer.
 */
export function parseNonNegativeBigInt(
  raw: string | undefined,
  name: string,
): bigint {
  const trimmed = raw?.trim();
  if (!trimmed) return 0n;
  try {
    const v = BigInt(trimmed);
    if (v < 0n) throw new Error("negative");
    return v;
  } catch {
    logger.warn(
      { raw: trimmed },
      `${name} invalid (need a non-negative integer) — using 0.`,
    );
    return 0n;
  }
}

// Poll cadence. Floored at 60s and defaulted to 6h; a malformed value falls
// back to the default rather than crashing the server at boot.
const DEFAULT_INTERVAL_MS = 6 * 60 * 60 * 1000;
const KEEPER_INTERVAL_MS = parseFlooredMs(
  process.env["KEEPER_INTERVAL_MS"],
  60_000,
  DEFAULT_INTERVAL_MS,
  "KEEPER_INTERVAL_MS",
);

// How many missed cycles before the keeper is considered stalled. A cycle that
// merely finds nothing to forward still counts as healthy, so this trips only
// when the loop itself stops completing (crash, hung RPC, out-of-gas, etc.).
// Defaulted to 3 and floored at 2 so a single slow/late cycle never alerts.
const STALE_MULTIPLIER = parseFlooredInt(
  process.env["KEEPER_STALE_MULTIPLIER"],
  2,
  3,
  "KEEPER_STALE_MULTIPLIER",
);

// Warn when the staking reward period is within this window of lapsing while the
// stream still has funds ready to forward — that combination means holders are
// about to stop being funded even though money is sitting available. Default 24h.
const DEFAULT_LAPSE_WARNING_MS = 24 * 60 * 60 * 1000;
const PERIOD_LAPSE_WARNING_MS = parseFlooredMs(
  process.env["KEEPER_PERIOD_LAPSE_WARNING_MS"],
  60_000,
  DEFAULT_LAPSE_WARNING_MS,
  "KEEPER_PERIOD_LAPSE_WARNING_MS",
);

// Cadence of the health check / alert loop. Frequent enough to surface a stall
// promptly, but never more often than once a minute, and never slower than the
// keeper's own cadence.
const HEALTH_CHECK_INTERVAL_MS = Math.max(
  60_000,
  Math.min(KEEPER_INTERVAL_MS, 60 * 60 * 1000),
);

// How long the keeper can stay in an alerting state (warning/stalled) before the
// chat webhook gets a reminder ping. The initial alert fires on the transition;
// this re-sends a reminder on this cadence while the incident is unresolved so a
// hours-long stall doesn't get scrolled past and forgotten. Reminders can only
// land on a health-check tick, so the effective floor is HEALTH_CHECK_INTERVAL_MS.
// Defaulted to 3h and floored at 60s; a malformed value falls back to the default.
const DEFAULT_REALERT_INTERVAL_MS = 3 * 60 * 60 * 1000;
const REALERT_INTERVAL_MS = (() => {
  const raw = process.env["KEEPER_REALERT_INTERVAL_MS"];
  if (!raw) return DEFAULT_REALERT_INTERVAL_MS;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 60_000) {
    logger.warn(
      { raw },
      `KEEPER_REALERT_INTERVAL_MS invalid (need >= 60000ms) — using default ${DEFAULT_REALERT_INTERVAL_MS}ms.`,
    );
    return DEFAULT_REALERT_INTERVAL_MS;
  }
  return Math.floor(n);
})();

// Optional chat webhook (Slack/Discord incoming webhook URL) for keeper alerts.
// When unset, alerting stays log-only (the team's primary signal is still the
// error-level logs). Validated to an http(s) URL so a typo fails loudly at boot
// rather than silently swallowing every alert.
const ALERT_WEBHOOK_URL = (() => {
  const raw = process.env["KEEPER_ALERT_WEBHOOK_URL"]?.trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:")
      throw new Error("not http(s)");
    return raw;
  } catch {
    logger.warn(
      "KEEPER_ALERT_WEBHOOK_URL is set but is not a valid http(s) URL — chat alerts disabled.",
    );
    return null;
  }
})();

// Optional native value (MON) to send with each poke to cover the Sablier
// withdraw fee, in wei. Default 0 — set if the stream's minimum fee is non-zero.
// A malformed value falls back to 0 rather than crashing the server at boot.
const KEEPER_POKE_VALUE_WEI = parseNonNegativeBigInt(
  process.env["KEEPER_POKE_VALUE_WEI"],
  "KEEPER_POKE_VALUE_WEI",
);

function resolveKey(): Hex | null {
  const raw = process.env["STREAMER_KEEPER_PRIVATE_KEY"]?.trim();
  if (!raw) return null;
  const k = raw.startsWith("0x") ? raw : `0x${raw}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(k)) {
    logger.warn(
      "STREAMER_KEEPER_PRIVATE_KEY is set but malformed — keeper disabled.",
    );
    return null;
  }
  return k as Hex;
}

// --- Poke targets -------------------------------------------------------------
// The keeper pokes each configured streamer independently. "staking" carries the
// extra reward-period-lapse warning logic; "locker" only has stall detection (its
// reward reserve has no on-chain period to lapse). Built once from env at load.
type TargetLabel = "staking" | "locker" | "locker-v1";

type PokeTarget = {
  label: TargetLabel;
  address: Address;
};

const POKE_TARGETS: PokeTarget[] = [
  ...(STREAMER_ADDRESS
    ? [{ label: "staking" as const, address: STREAMER_ADDRESS }]
    : []),
  ...(LOCKER_STREAMER_ADDRESS
    ? [{ label: "locker" as const, address: LOCKER_STREAMER_ADDRESS }]
    : []),
  // Legacy v1 locker streamer, poked during the migration window. Stall-only
  // health (no on-chain period), same as the active locker target.
  ...(LOCKER_STREAMER_ADDRESS_V1
    ? [{ label: "locker-v1" as const, address: LOCKER_STREAMER_ADDRESS_V1 }]
    : []),
];

// --- Health state (in-memory) -------------------------------------------------
// Tracks each target's recent activity so a stalled loop can be detected and
// surfaced. Reset on process restart; combined with fresh on-chain reads in
// getKeeperHealth().
type TargetState = {
  lastCycleAt: number | null;
  lastForwardAt: number | null;
  lastForwardAmountWei: bigint | null;
  consecutiveFailures: number;
  lastError: string | null;
  lastErrorAt: number | null;
};

function freshTargetState(): TargetState {
  return {
    lastCycleAt: null,
    lastForwardAt: null,
    lastForwardAmountWei: null,
    consecutiveFailures: 0,
    lastError: null,
    lastErrorAt: null,
  };
}

const startedAt = Date.now();
let keeperAccount: ReturnType<typeof privateKeyToAccount> | null = null;
const targetState = new Map<TargetLabel, TargetState>(
  POKE_TARGETS.map((t) => [t.label, freshTargetState()]),
);

// Last keeper status pushed to the chat webhook. Used to de-duplicate alerts so
// we notify on state transitions (ok -> warning/stalled and back) rather than on
// every health-check tick.
let lastNotifiedStatus: KeeperStatus | null = null;
// When the keeper first entered its current (continuous) unhealthy run, and when
// we last pinged the webhook about it. These drive the periodic re-alert: while
// the keeper stays unhealthy, a reminder is re-sent every REALERT_INTERVAL_MS and
// reports total time unhealthy. Both reset to null on recovery.
let unhealthySince: number | null = null;
let lastAlertSentAt: number | null = null;

type KeeperStatus = "ok" | "warning" | "stalled" | "disabled";

// Per-target health snapshot. The staking target additionally reports
// periodFinish; the locker target leaves it null.
export type KeeperTargetHealth = {
  label: TargetLabel;
  streamerAddress: string;
  status: KeeperStatus;
  alerts: string[];
  lastCycleAt: string | null;
  lastForwardAt: string | null;
  lastForwardAmount: string | null;
  consecutiveFailures: number;
  lastError: string | null;
  lastErrorAt: string | null;
  pendingForward: string | null;
  periodFinish: string | null;
};

export type KeeperHealth = {
  configured: boolean;
  status: KeeperStatus;
  alerts: string[];
  keeperAddress: string | null;
  // Backward-compatible top-level fields mirror the STAKING target (the primary
  // one). `lockerStreamerAddress` and the per-target `targets` array expose the
  // full picture for both forwarders.
  streamerAddress: string | null;
  lockerStreamerAddress: string | null;
  intervalMs: number;
  lastCycleAt: string | null;
  lastForwardAt: string | null;
  lastForwardAmount: string | null;
  consecutiveFailures: number;
  lastError: string | null;
  lastErrorAt: string | null;
  periodFinish: string | null;
  pendingForward: string | null;
  targets: KeeperTargetHealth[];
  checkedAt: string;
};

const toIso = (ms: number | null): string | null =>
  ms === null ? null : new Date(ms).toISOString();

// Pure inputs to the health classifier. Everything time-, config-, and
// chain-dependent is passed in explicitly so the classification is deterministic
// and unit-testable without touching the clock, env, or the network.
export type KeeperHealthInputs = {
  configured: boolean;
  now: number;
  startedAt: number;
  lastCycleAt: number | null;
  intervalMs: number;
  staleMultiplier: number;
  periodLapseWarningMs: number;
  // On-chain reads (null when the read failed / is unavailable).
  periodFinishSec: bigint | null;
  pendingForwardWei: bigint | null;
};

export type KeeperHealthClassification = {
  status: KeeperStatus;
  alerts: string[];
};

/**
 * Pure health classifier — the single source of truth for keeper status.
 *
 * - "disabled" when the keeper is not configured.
 * - "stalled" once no cycle has completed for `intervalMs * staleMultiplier`
 *   (measured from boot when no cycle has ever completed). A cycle that merely
 *   forwarded 0 still counts as completed, so a quiet stream stays "ok".
 * - "warning" when the staking reward period is within `periodLapseWarningMs`
 *   of lapsing AND the stream still has a non-zero amount ready to forward.
 *   Never downgrades a "stalled" status.
 */
export function classifyKeeperHealth(
  input: KeeperHealthInputs,
): KeeperHealthClassification {
  const alerts: string[] = [];
  let status: KeeperStatus = input.configured ? "ok" : "disabled";

  if (!input.configured) return { status, alerts };

  // Stall detection: how long since the loop last completed a cycle. If it has
  // never completed one, measure from boot so a wedged keeper still trips.
  const staleAfterMs = input.intervalMs * input.staleMultiplier;
  const referenceAt = input.lastCycleAt ?? input.startedAt;
  const sinceMs = input.now - referenceAt;
  if (sinceMs > staleAfterMs) {
    status = "stalled";
    const sinceSec = Math.round(sinceMs / 1000);
    const expectSec = Math.round(staleAfterMs / 1000);
    alerts.push(
      input.lastCycleAt === null
        ? `keeper has not completed a cycle since boot ${sinceSec}s ago (expected within ${expectSec}s)`
        : `keeper last completed a cycle ${sinceSec}s ago (expected within ${expectSec}s)`,
    );
  }

  // Reward period about to lapse while the stream still has funds to forward.
  if (
    input.periodFinishSec !== null &&
    input.pendingForwardWei !== null &&
    input.pendingForwardWei > 0n
  ) {
    const finishMs = Number(input.periodFinishSec) * 1000;
    const untilMs = finishMs - input.now;
    if (untilMs <= input.periodLapseWarningMs) {
      const ready = formatUnits(input.pendingForwardWei, TOKEN_DECIMALS);
      alerts.push(
        untilMs <= 0
          ? `staking reward period has lapsed but the stream still has ${ready} $LOSERS ready to forward`
          : `staking reward period lapses in ${Math.round(untilMs / 1000)}s but the stream still has ${ready} $LOSERS ready to forward`,
      );
      if (status !== "stalled") status = "warning";
    }
  }

  return { status, alerts };
}

// Read-only simulation of poke() for a given streamer: returns how much the next
// poke would forward right now (0 when nothing is streamed / below the dust
// threshold).
async function simulateForward(
  account: ReturnType<typeof privateKeyToAccount>,
  address: Address,
): Promise<{ forwarded: bigint; request: unknown }> {
  const { result, request } = await withRpcLimit(() =>
    publicClient.simulateContract({
      account,
      address,
      abi: streamerAbi,
      functionName: "poke",
      value: KEEPER_POKE_VALUE_WEI,
    }),
  );
  return { forwarded: result as bigint, request };
}

// Runs one poke cycle for a single target. Returns the amount forwarded (0 when
// skipped). Throws on any RPC/tx failure so the caller can record it against that
// target's health state.
async function pokeOnce(
  account: ReturnType<typeof privateKeyToAccount>,
  target: PokeTarget,
): Promise<bigint> {
  const walletClient = createWalletClient({
    account,
    chain: monadMainnet,
    transport: http(RPC_URL, {
      retryCount: 3,
      retryDelay: 500,
      timeout: 15_000,
    }),
  });

  // Simulate first so we don't burn gas on a no-op (and to surface reverts).
  const { forwarded, request } = await simulateForward(account, target.address);

  if (forwarded === 0n) {
    // Nothing streamed yet / below dust threshold — skip the tx to save gas.
    logger.debug(
      { pool: target.label },
      "keeper: poke would forward 0 — skipping tx this cycle.",
    );
    return 0n;
  }

  const hash = await withRpcLimit(() =>
    walletClient.writeContract(
      request as Parameters<typeof walletClient.writeContract>[0],
    ),
  );
  logger.info(
    {
      hash,
      pool: target.label,
      forwarded: formatUnits(forwarded, TOKEN_DECIMALS),
    },
    `keeper: poke() submitted — topping up ${target.label} reward pool`,
  );
  await withRpcLimit(() => publicClient.waitForTransactionReceipt({ hash }));
  logger.info({ hash, pool: target.label }, "keeper: poke() confirmed");
  return forwarded;
}

// Worst-of aggregation: a single stalled target makes the whole keeper stalled,
// a warning beats ok. Used to roll per-target statuses into one overall status.
function worseStatus(a: KeeperStatus, b: KeeperStatus): KeeperStatus {
  const rank: Record<KeeperStatus, number> = {
    disabled: 0,
    ok: 1,
    warning: 2,
    stalled: 3,
  };
  return rank[a] >= rank[b] ? a : b;
}

/**
 * Snapshot of keeper health: per-target in-memory cycle history combined with
 * best-effort fresh on-chain reads, plus an aggregate roll-up. Safe to call
 * regardless of whether the keeper is configured (chain reads are skipped/tolerant
 * when they can't run).
 */
export async function getKeeperHealth(): Promise<KeeperHealth> {
  const now = Date.now();
  const configured = !!(POKE_TARGETS.length > 0 && keeperAccount);

  // Staking reward period — only relevant to the staking target's warning logic.
  let periodFinishSec: bigint | null = null;
  try {
    periodFinishSec = await withRpcLimit(() =>
      publicClient.readContract({
        address: STAKING_ADDRESS,
        abi: stakingReadAbi,
        functionName: "periodFinish",
      }),
    );
  } catch (err) {
    logger.debug({ err }, "keeper health: periodFinish read failed");
  }

  const targets: KeeperTargetHealth[] = [];
  for (const target of POKE_TARGETS) {
    const st = targetState.get(target.label) ?? freshTargetState();
    const isStaking = target.label === "staking";

    // Best-effort simulate — never let a transient RPC failure break the status
    // response; report null and rely on cycle history instead.
    let pendingForwardWei: bigint | null = null;
    if (configured && keeperAccount) {
      try {
        pendingForwardWei = (
          await simulateForward(keeperAccount, target.address)
        ).forwarded;
      } catch (err) {
        logger.debug(
          { err, pool: target.label },
          "keeper health: poke simulate failed",
        );
      }
    }

    const { status, alerts } = classifyKeeperHealth({
      configured,
      now,
      startedAt,
      lastCycleAt: st.lastCycleAt,
      intervalMs: KEEPER_INTERVAL_MS,
      staleMultiplier: STALE_MULTIPLIER,
      periodLapseWarningMs: PERIOD_LAPSE_WARNING_MS,
      // The reward-period lapse warning only applies to the staking pool; the
      // locker reserve has no on-chain period, so it only gets stall detection.
      periodFinishSec: isStaking ? periodFinishSec : null,
      pendingForwardWei,
    });

    targets.push({
      label: target.label,
      streamerAddress: target.address,
      status,
      alerts: alerts.map((a) => `${target.label}: ${a}`),
      lastCycleAt: toIso(st.lastCycleAt),
      lastForwardAt: toIso(st.lastForwardAt),
      lastForwardAmount:
        st.lastForwardAmountWei === null
          ? null
          : formatUnits(st.lastForwardAmountWei, TOKEN_DECIMALS),
      consecutiveFailures: st.consecutiveFailures,
      lastError: st.lastError,
      lastErrorAt: toIso(st.lastErrorAt),
      pendingForward:
        pendingForwardWei === null
          ? null
          : formatUnits(pendingForwardWei, TOKEN_DECIMALS),
      periodFinish:
        isStaking && periodFinishSec !== null
          ? new Date(Number(periodFinishSec) * 1000).toISOString()
          : null,
    });
  }

  // Aggregate: overall status is the worst of all targets; alerts concatenate.
  const status: KeeperStatus = configured
    ? targets.reduce<KeeperStatus>((acc, t) => worseStatus(acc, t.status), "ok")
    : "disabled";
  const alerts = targets.flatMap((t) => t.alerts);

  // Backward-compatible top-level fields mirror the staking target (the primary
  // one), falling back to the first configured target if staking isn't set.
  const primary =
    targets.find((t) => t.label === "staking") ?? targets[0] ?? null;

  return {
    configured,
    status,
    alerts,
    keeperAddress: keeperAccount?.address ?? null,
    streamerAddress: STREAMER_ADDRESS ?? null,
    lockerStreamerAddress: LOCKER_STREAMER_ADDRESS ?? null,
    intervalMs: KEEPER_INTERVAL_MS,
    lastCycleAt: primary?.lastCycleAt ?? null,
    lastForwardAt: primary?.lastForwardAt ?? null,
    lastForwardAmount: primary?.lastForwardAmount ?? null,
    consecutiveFailures: primary?.consecutiveFailures ?? 0,
    lastError: primary?.lastError ?? null,
    lastErrorAt: primary?.lastErrorAt ?? null,
    periodFinish: primary?.periodFinish ?? null,
    pendingForward: primary?.pendingForward ?? null,
    targets,
    checkedAt: new Date(now).toISOString(),
  };
}

// Post a single alert message to the configured chat webhook. The payload carries
// both `text` (Slack) and `content` (Discord) so one URL works for either service
// — each platform ignores the field it doesn't recognise. Best-effort: failures
// are logged and swallowed so a flaky webhook never breaks the health loop.
async function postWebhook(message: string): Promise<void> {
  if (!ALERT_WEBHOOK_URL) return;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    let res: Response;
    try {
      res = await fetch(ALERT_WEBHOOK_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: message, content: message }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
    if (!res.ok) {
      logger.warn(
        { status: res.status },
        "keeper: chat webhook returned a non-2xx status",
      );
    }
  } catch (err) {
    logger.warn({ err }, "keeper: failed to post chat webhook alert");
  }
}

// Human-readable elapsed duration (e.g. "2h 5m", "45s") for re-alert messages.
function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  if (s > 0 || parts.length === 0) parts.push(`${s}s`);
  return parts.join(" ");
}

// Notify the chat webhook about the keeper's alerting status. Two behaviours:
//   1. Transitions — a message on each change (ok -> warning/stalled and recovery)
//      rather than a repeat every health-check interval.
//   2. Re-alerts — while the keeper stays unhealthy, a reminder is re-sent every
//      REALERT_INTERVAL_MS (reporting total time unhealthy) so a long-running
//      incident stays visible instead of being scrolled past after one message.
// No-op when no webhook is set.
async function notifyOnStatusChange(health: KeeperHealth): Promise<void> {
  if (!ALERT_WEBHOOK_URL) return;
  const status = health.status;
  const now = Date.now();
  const isAlerting = status === "stalled" || status === "warning";

  // Same status as last notified: no transition. While still in an alerting state,
  // re-send a reminder once the re-alert interval has elapsed since the last ping.
  if (status === lastNotifiedStatus) {
    if (
      isAlerting &&
      unhealthySince !== null &&
      lastAlertSentAt !== null &&
      now - lastAlertSentAt >= REALERT_INTERVAL_MS
    ) {
      lastAlertSentAt = now;
      const forStr = formatDuration(now - unhealthySince);
      const prefix =
        status === "stalled"
          ? `🚨 $LOSERS reward-funding keeper STILL STALLED (unhealthy for ${forStr})`
          : `⚠️ $LOSERS reward-funding keeper STILL in warning (unhealthy for ${forStr})`;
      await postWebhook(`${prefix} — ${health.alerts.join("; ")}`);
    }
    return;
  }

  const previous = lastNotifiedStatus;
  lastNotifiedStatus = status;

  if (status === "stalled" || status === "warning") {
    // Entering (or moving between) an alerting state. Anchor the unhealthy run at
    // the first entry from a healthy state so re-alerts report total duration even
    // if the keeper escalates warning -> stalled mid-incident.
    if (previous !== "stalled" && previous !== "warning") {
      unhealthySince = now;
    }
    lastAlertSentAt = now;
    if (status === "stalled") {
      await postWebhook(
        `🚨 $LOSERS reward-funding keeper STALLED — ${health.alerts.join("; ")}`,
      );
    } else {
      await postWebhook(
        `⚠️ $LOSERS reward-funding keeper warning — ${health.alerts.join("; ")}`,
      );
    }
  } else if (
    (status === "ok" || status === "disabled") &&
    (previous === "stalled" || previous === "warning")
  ) {
    unhealthySince = null;
    lastAlertSentAt = null;
    await postWebhook(
      `✅ $LOSERS reward-funding keeper recovered — status is now ${status}.`,
    );
  }
}

// Evaluate health and emit a log-based alert when the keeper is unhealthy. This
// is the team's primary signal — error-level logs are alertable in deployment —
// and, when a chat webhook is configured, transitions are also pushed there.
async function runHealthCheck(): Promise<void> {
  try {
    const health = await getKeeperHealth();
    if (health.status === "stalled") {
      logger.error(
        { health },
        `ALERT: reward-funding keeper stalled — ${health.alerts.join("; ")}`,
      );
    } else if (health.status === "warning") {
      logger.warn(
        { health },
        `reward-funding keeper warning — ${health.alerts.join("; ")}`,
      );
    } else {
      logger.debug({ status: health.status }, "keeper health check: ok");
    }
    await notifyOnStatusChange(health);
  } catch (err) {
    logger.warn({ err }, "keeper: health check failed");
  }
}

// Pokes a single target and records the outcome against its health state. Each
// target is independent: one throwing never prevents the others from being poked.
async function tickTarget(
  account: ReturnType<typeof privateKeyToAccount>,
  target: PokeTarget,
): Promise<void> {
  const st = targetState.get(target.label) ?? freshTargetState();
  targetState.set(target.label, st);
  try {
    const forwarded = await pokeOnce(account, target);
    st.lastCycleAt = Date.now();
    st.consecutiveFailures = 0;
    st.lastError = null;
    st.lastErrorAt = null;
    if (forwarded > 0n) {
      st.lastForwardAt = st.lastCycleAt;
      st.lastForwardAmountWei = forwarded;
    }
  } catch (err) {
    st.consecutiveFailures += 1;
    st.lastError = err instanceof Error ? err.message : String(err);
    st.lastErrorAt = Date.now();
    logger.warn(
      { err, pool: target.label, consecutiveFailures: st.consecutiveFailures },
      "keeper: poke cycle failed (will retry next interval)",
    );
  }
}

/**
 * Start the background keeper loop. No-op (logs why) unless at least one streamer
 * address and a keeper private key are configured. Pokes every configured target
 * (staking and/or locker) each tick.
 */
export function startKeeperLoop(): void {
  const key = resolveKey();
  if (POKE_TARGETS.length === 0 || !key) {
    logger.info(
      {
        hasStreamer: !!STREAMER_ADDRESS,
        hasLockerStreamer: !!LOCKER_STREAMER_ADDRESS,
        hasKey: !!key,
      },
      "keeper: not configured (need STREAMER_ADDRESS and/or LOCKER_STREAMER_ADDRESS + STREAMER_KEEPER_PRIVATE_KEY) — staying off.",
    );
    return;
  }

  const account = privateKeyToAccount(key);
  keeperAccount = account;
  logger.info(
    {
      keeper: account.address,
      targets: POKE_TARGETS.map((t) => ({
        pool: t.label,
        streamer: t.address,
      })),
      intervalMs: KEEPER_INTERVAL_MS,
    },
    "keeper: started",
  );

  // Poke every configured target each tick, sequentially so they share the RPC
  // rate limiter cleanly. Each target tracks its own health independently.
  const tick = async () => {
    for (const target of POKE_TARGETS) {
      await tickTarget(account, target);
    }
  };

  // Run shortly after boot, then on the interval.
  setTimeout(tick, 10_000);
  setInterval(tick, KEEPER_INTERVAL_MS);

  // Health check / alert loop — independent of the poke cadence so a stall is
  // surfaced promptly even when the keeper interval is long.
  setTimeout(runHealthCheck, 30_000);
  setInterval(runHealthCheck, HEALTH_CHECK_INTERVAL_MS);
}
