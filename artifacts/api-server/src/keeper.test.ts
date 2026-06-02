import { describe, it, expect } from "vitest";
import {
  classifyKeeperHealth,
  parseFlooredMs,
  parseFlooredInt,
  parseNonNegativeBigInt,
  type KeeperHealthInputs,
} from "./keeper";

// Fixed reference clock so every case is deterministic.
const NOW = 1_750_000_000_000;
const INTERVAL_MS = 6 * 60 * 60 * 1000; // 6h
const STALE_MULTIPLIER = 3;
const STALE_AFTER_MS = INTERVAL_MS * STALE_MULTIPLIER; // 18h
const LAPSE_WARNING_MS = 24 * 60 * 60 * 1000; // 24h

// A configured, freshly-cycled, fully-healthy baseline. Individual tests tweak
// only the fields they care about.
function baseInputs(
  overrides: Partial<KeeperHealthInputs> = {},
): KeeperHealthInputs {
  return {
    configured: true,
    now: NOW,
    startedAt: NOW - INTERVAL_MS, // booted one interval ago
    lastCycleAt: NOW - 1000, // a cycle just completed
    intervalMs: INTERVAL_MS,
    staleMultiplier: STALE_MULTIPLIER,
    periodLapseWarningMs: LAPSE_WARNING_MS,
    periodFinishSec: BigInt(Math.floor(NOW / 1000) + 7 * 24 * 60 * 60), // a week out
    pendingForwardWei: 0n,
    ...overrides,
  };
}

describe("classifyKeeperHealth", () => {
  it("stays healthy after a cycle that forwarded 0", () => {
    // A completed cycle that found nothing to forward must still count as
    // healthy — a quiet stream is not a stalled keeper.
    const result = classifyKeeperHealth(baseInputs({ pendingForwardWei: 0n }));
    expect(result.status).toBe("ok");
    expect(result.alerts).toEqual([]);
  });

  it("is stalled after the stale window with no completed cycle since boot", () => {
    const result = classifyKeeperHealth(
      baseInputs({
        lastCycleAt: null,
        startedAt: NOW - (STALE_AFTER_MS + 1000), // booted past the stale window, never cycled
      }),
    );
    expect(result.status).toBe("stalled");
    expect(result.alerts).toHaveLength(1);
    expect(result.alerts[0]).toContain("has not completed a cycle since boot");
  });

  it("is stalled after the stale window when the last cycle is too old", () => {
    const result = classifyKeeperHealth(
      baseInputs({ lastCycleAt: NOW - (STALE_AFTER_MS + 1000) }),
    );
    expect(result.status).toBe("stalled");
    expect(result.alerts[0]).toContain("last completed a cycle");
  });

  it("is not stalled exactly at the stale window boundary", () => {
    // Stall trips strictly after the window (sinceMs > staleAfterMs), so the
    // exact boundary is still healthy.
    const result = classifyKeeperHealth(
      baseInputs({ lastCycleAt: NOW - STALE_AFTER_MS }),
    );
    expect(result.status).toBe("ok");
    expect(result.alerts).toEqual([]);
  });

  it("warns when periodFinish is near and there is a pending forward", () => {
    const result = classifyKeeperHealth(
      baseInputs({
        periodFinishSec: BigInt(Math.floor(NOW / 1000) + 60 * 60), // lapses in 1h (< 24h window)
        pendingForwardWei: 5n * 10n ** 18n, // 5 $LOSERS ready
      }),
    );
    expect(result.status).toBe("warning");
    expect(result.alerts).toHaveLength(1);
    expect(result.alerts[0]).toContain("ready to forward");
  });

  it("warns when the reward period has already lapsed with a pending forward", () => {
    const result = classifyKeeperHealth(
      baseInputs({
        periodFinishSec: BigInt(Math.floor(NOW / 1000) - 60), // already lapsed
        pendingForwardWei: 1n * 10n ** 18n,
      }),
    );
    expect(result.status).toBe("warning");
    expect(result.alerts[0]).toContain("has lapsed");
  });

  it("does not warn when periodFinish is near but nothing is pending", () => {
    const result = classifyKeeperHealth(
      baseInputs({
        periodFinishSec: BigInt(Math.floor(NOW / 1000) + 60 * 60), // lapses in 1h
        pendingForwardWei: 0n, // but nothing to forward
      }),
    );
    expect(result.status).toBe("ok");
    expect(result.alerts).toEqual([]);
  });

  it("does not warn when a pending forward exists but periodFinish is far off", () => {
    const result = classifyKeeperHealth(
      baseInputs({
        periodFinishSec: BigInt(Math.floor(NOW / 1000) + 7 * 24 * 60 * 60), // a week out
        pendingForwardWei: 5n * 10n ** 18n,
      }),
    );
    expect(result.status).toBe("ok");
    expect(result.alerts).toEqual([]);
  });

  it("does not warn when on-chain reads are unavailable", () => {
    const result = classifyKeeperHealth(
      baseInputs({ periodFinishSec: null, pendingForwardWei: null }),
    );
    expect(result.status).toBe("ok");
    expect(result.alerts).toEqual([]);
  });

  it("is disabled (and emits no alerts) when unconfigured", () => {
    // Even with a wedged loop and an imminent lapse, an unconfigured keeper is
    // simply "disabled" — it isn't supposed to be running.
    const result = classifyKeeperHealth(
      baseInputs({
        configured: false,
        lastCycleAt: null,
        startedAt: NOW - (STALE_AFTER_MS + 1000),
        periodFinishSec: BigInt(Math.floor(NOW / 1000) - 60),
        pendingForwardWei: 5n * 10n ** 18n,
      }),
    );
    expect(result.status).toBe("disabled");
    expect(result.alerts).toEqual([]);
  });

  it("keeps stalled status even when a lapse warning also applies", () => {
    // A stall is the more severe signal and must not be downgraded to warning.
    const result = classifyKeeperHealth(
      baseInputs({
        lastCycleAt: NOW - (STALE_AFTER_MS + 1000),
        periodFinishSec: BigInt(Math.floor(NOW / 1000) + 60 * 60),
        pendingForwardWei: 5n * 10n ** 18n,
      }),
    );
    expect(result.status).toBe("stalled");
    // Both the stall alert and the lapse alert are surfaced.
    expect(result.alerts).toHaveLength(2);
  });
});

// --- Env-var parsers ---------------------------------------------------------
// These guard the keeper's config: a regression in the clamping logic could
// silently disable stall detection or send malformed pokes, so each parser is
// exercised across valid / missing / below-floor / malformed inputs.

describe("parseFlooredMs", () => {
  const FLOOR = 60_000;
  const DEFAULT = 6 * 60 * 60 * 1000;
  const NAME = "KEEPER_INTERVAL_MS";

  it("accepts a valid value at or above the floor", () => {
    expect(parseFlooredMs("120000", FLOOR, DEFAULT, NAME)).toBe(120_000);
  });

  it("accepts a value exactly at the floor", () => {
    expect(parseFlooredMs("60000", FLOOR, DEFAULT, NAME)).toBe(FLOOR);
  });

  it("floors a fractional value down to an integer", () => {
    expect(parseFlooredMs("90000.9", FLOOR, DEFAULT, NAME)).toBe(90_000);
  });

  it("uses the default when missing (undefined)", () => {
    expect(parseFlooredMs(undefined, FLOOR, DEFAULT, NAME)).toBe(DEFAULT);
  });

  it("uses the default when empty", () => {
    expect(parseFlooredMs("", FLOOR, DEFAULT, NAME)).toBe(DEFAULT);
  });

  it("clamps a below-floor value to the default", () => {
    expect(parseFlooredMs("1000", FLOOR, DEFAULT, NAME)).toBe(DEFAULT);
  });

  it("clamps a negative value to the default", () => {
    expect(parseFlooredMs("-120000", FLOOR, DEFAULT, NAME)).toBe(DEFAULT);
  });

  it("uses the default for a non-numeric value", () => {
    expect(parseFlooredMs("soon", FLOOR, DEFAULT, NAME)).toBe(DEFAULT);
  });

  it("uses the default for a non-finite value", () => {
    expect(parseFlooredMs("Infinity", FLOOR, DEFAULT, NAME)).toBe(DEFAULT);
    expect(parseFlooredMs("NaN", FLOOR, DEFAULT, NAME)).toBe(DEFAULT);
  });
});

describe("parseFlooredInt", () => {
  const FLOOR = 2;
  const DEFAULT = 3;
  const NAME = "KEEPER_STALE_MULTIPLIER";

  it("accepts a valid value above the floor", () => {
    expect(parseFlooredInt("5", FLOOR, DEFAULT, NAME)).toBe(5);
  });

  it("accepts a value exactly at the floor", () => {
    expect(parseFlooredInt("2", FLOOR, DEFAULT, NAME)).toBe(FLOOR);
  });

  it("floors a fractional value down to an integer", () => {
    expect(parseFlooredInt("4.8", FLOOR, DEFAULT, NAME)).toBe(4);
  });

  it("uses the default when missing (undefined)", () => {
    expect(parseFlooredInt(undefined, FLOOR, DEFAULT, NAME)).toBe(DEFAULT);
  });

  it("uses the default when empty", () => {
    expect(parseFlooredInt("", FLOOR, DEFAULT, NAME)).toBe(DEFAULT);
  });

  it("clamps a below-floor value to the default", () => {
    expect(parseFlooredInt("1", FLOOR, DEFAULT, NAME)).toBe(DEFAULT);
  });

  it("clamps a negative value to the default", () => {
    expect(parseFlooredInt("-5", FLOOR, DEFAULT, NAME)).toBe(DEFAULT);
  });

  it("uses the default for a non-numeric value", () => {
    expect(parseFlooredInt("many", FLOOR, DEFAULT, NAME)).toBe(DEFAULT);
  });
});

describe("parseNonNegativeBigInt", () => {
  const NAME = "KEEPER_POKE_VALUE_WEI";

  it("accepts a valid non-negative integer", () => {
    expect(parseNonNegativeBigInt("1000000000000000000", NAME)).toBe(
      10n ** 18n,
    );
  });

  it("accepts zero", () => {
    expect(parseNonNegativeBigInt("0", NAME)).toBe(0n);
  });

  it("trims surrounding whitespace", () => {
    expect(parseNonNegativeBigInt("  42  ", NAME)).toBe(42n);
  });

  it("defaults to 0n when missing (undefined)", () => {
    expect(parseNonNegativeBigInt(undefined, NAME)).toBe(0n);
  });

  it("defaults to 0n when empty or whitespace-only", () => {
    expect(parseNonNegativeBigInt("", NAME)).toBe(0n);
    expect(parseNonNegativeBigInt("   ", NAME)).toBe(0n);
  });

  it("defaults to 0n for a negative value", () => {
    expect(parseNonNegativeBigInt("-1", NAME)).toBe(0n);
  });

  it("defaults to 0n for a fractional / non-integer value", () => {
    expect(parseNonNegativeBigInt("1.5", NAME)).toBe(0n);
  });

  it("defaults to 0n for a non-numeric value", () => {
    expect(parseNonNegativeBigInt("lots", NAME)).toBe(0n);
  });
});
