import { Router, type IRouter } from "express";
import { and, desc, eq } from "drizzle-orm";
import { formatUnits, getAddress, recoverMessageAddress } from "viem";
import { db, lockMetadataTable, lockCommentsTable } from "@workspace/db";
import {
  GetLocksResponse,
  UpdateLockMetadataBody,
  UpdateLockMetadataResponse,
  GetLockCommentsResponse,
  PostLockCommentBody,
  PostLockCommentResponse,
  SearchGifsResponse,
} from "@workspace/api-zod";
import {
  publicClient,
  LOCKER_ADDRESS,
  lockerReadAbi,
  erc20MetaAbi,
  withRpcLimit,
} from "../lib/chain";

const router: IRouter = Router();

const REWARD_TOKEN_DECIMALS = 18; // $LOSERS — the token fees/rewards are denominated in.
const LOCKS_PAGE = 200; // getLocks fan-out chunk size.
const MAX_LOCKS = 5_000; // safety cap on how many locks we read per snapshot.
const CACHE_TTL_MS = 15_000;
const SIG_FRESHNESS_MS = 10 * 60 * 1000; // accept signatures issued within ±10 minutes.

type LockDirectory = ReturnType<typeof GetLocksResponse.parse>;

let cache: { data: LockDirectory; expiresAt: number } | null = null;
let inflight: Promise<LockDirectory> | null = null;

function invalidateLocksCache(): void {
  cache = null;
}

type OnChainLock = {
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

const locker = { address: LOCKER_ADDRESS, abi: lockerReadAbi } as const;

async function readAllLocks(count: number): Promise<OnChainLock[]> {
  const limit = Math.min(count, MAX_LOCKS);
  const out: OnChainLock[] = [];
  for (let offset = 0; offset < limit; offset += LOCKS_PAGE) {
    const pageLimit = Math.min(LOCKS_PAGE, limit - offset);
    const page = (await withRpcLimit(() =>
      publicClient.readContract({
        ...locker,
        functionName: "getLocks",
        args: [BigInt(offset), BigInt(pageLimit)],
      }),
    )) as readonly OnChainLock[];
    out.push(...page);
  }
  return out;
}

async function readTokenMeta(
  tokens: string[],
): Promise<Map<string, { symbol: string | null; decimals: number | null }>> {
  const meta = new Map<
    string,
    { symbol: string | null; decimals: number | null }
  >();
  await Promise.all(
    tokens.map(async (token) => {
      const address = token as `0x${string}`;
      const [symbol, decimals] = await Promise.all([
        withRpcLimit(() =>
          publicClient
            .readContract({
              address,
              abi: erc20MetaAbi,
              functionName: "symbol",
            })
            .catch(() => null),
        ),
        withRpcLimit(() =>
          publicClient
            .readContract({
              address,
              abi: erc20MetaAbi,
              functionName: "decimals",
            })
            .catch(() => null),
        ),
      ]);
      meta.set(token.toLowerCase(), {
        symbol: typeof symbol === "string" ? symbol : null,
        decimals: typeof decimals === "number" ? decimals : null,
      });
    }),
  );
  return meta;
}

function imageUrlFor(imagePath: string | null): string | null {
  // objectPath looks like "/objects/uploads/uuid"; the storage route serves it
  // at "/api/storage/objects/uploads/uuid" (= "/api/storage" + objectPath).
  if (!imagePath) return null;
  return `/api/storage${imagePath}`;
}

async function buildDirectory(): Promise<LockDirectory> {
  const count = Number(
    await withRpcLimit(() =>
      publicClient.readContract({ ...locker, functionName: "locksCount" }),
    ),
  );

  if (count === 0) {
    return GetLocksResponse.parse({
      entries: [],
      count: 0,
      generatedAt: new Date().toISOString(),
    });
  }

  const locks = await readAllLocks(count);

  const uniqueTokens = Array.from(
    new Set(locks.map((l) => l.token.toLowerCase())),
  );
  const tokenMeta = await readTokenMeta(uniqueTokens);

  // Only this locker's metadata namespace — lock ids are not unique across
  // locker deployments (v2 restarts numbering at 0), so a global read would
  // surface stale v1 rows on unrelated v2 lock ids.
  const metaRows = await db
    .select({
      lockId: lockMetadataTable.lockId,
      name: lockMetadataTable.name,
      description: lockMetadataTable.description,
      imagePath: lockMetadataTable.imagePath,
    })
    .from(lockMetadataTable)
    .where(eq(lockMetadataTable.lockerAddress, LOCKER_ADDRESS));
  const metaById = new Map(metaRows.map((m) => [m.lockId, m]));

  const nowSec = BigInt(Math.floor(Date.now() / 1000));

  const entries = locks
    .map((lock, lockId) => {
      const tm = tokenMeta.get(lock.token.toLowerCase()) ?? {
        symbol: null,
        decimals: null,
      };
      const meta = metaById.get(lockId);
      const tokenDecimals = tm.decimals ?? 18;
      return {
        lockId,
        token: getAddress(lock.token),
        tokenSymbol: tm.symbol,
        tokenDecimals: tm.decimals,
        owner: getAddress(lock.owner),
        amount: formatUnits(lock.amount, tokenDecimals),
        createdAt: Number(lock.createdAt),
        unlockTime: Number(lock.unlockTime),
        durationDays: Number(lock.durationDays),
        feePaid: formatUnits(lock.feePaid, REWARD_TOKEN_DECIMALS),
        rewardEarned: formatUnits(lock.rewardEarned, REWARD_TOKEN_DECIMALS),
        withdrawn: lock.withdrawn,
        isUnlockable: !lock.withdrawn && lock.unlockTime <= nowSec,
        name: meta?.name ?? null,
        description: meta?.description ?? null,
        imageUrl: imageUrlFor(meta?.imagePath ?? null),
      };
    })
    .sort((a, b) => b.createdAt - a.createdAt);

  return GetLocksResponse.parse({
    entries,
    count,
    generatedAt: new Date().toISOString(),
  });
}

async function getDirectory(): Promise<LockDirectory> {
  if (cache && cache.expiresAt > Date.now()) return cache.data;
  if (!inflight) {
    inflight = buildDirectory()
      .then((data) => {
        cache = { data, expiresAt: Date.now() + CACHE_TTL_MS };
        return data;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

router.get("/locks", async (req, res) => {
  try {
    const data = await getDirectory();
    res.json(data);
  } catch (err) {
    req.log.error({ err }, "failed to build lock directory");
    if (cache) {
      res.json(cache.data);
      return;
    }
    res.status(502).json({ error: "Failed to load locks" });
  }
});

// Canonical message the owner signs. MUST match the frontend exactly.
export function buildUpdateMessage(params: {
  lockId: number;
  name: string;
  description: string;
  imagePath: string;
  issuedAt: number;
}): string {
  return [
    "$LOSERS Locker — Update lock metadata",
    "",
    `Lock ID: ${params.lockId}`,
    `Name: ${params.name}`,
    `Description: ${params.description}`,
    `Image: ${params.imagePath}`,
    `Issued At: ${params.issuedAt}`,
  ].join("\n");
}

function clean(value: string | null | undefined, max: number): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  return trimmed.slice(0, max);
}

router.put("/locks/:lockId/metadata", async (req, res) => {
  const lockId = Number(req.params.lockId);
  if (!Number.isInteger(lockId) || lockId < 0) {
    res.status(400).json({ error: "Invalid lock id" });
    return;
  }

  const parsed = UpdateLockMetadataBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }
  const { name, description, imagePath, signature, issuedAt } = parsed.data;

  if (Math.abs(Date.now() - issuedAt) > SIG_FRESHNESS_MS) {
    res.status(400).json({ error: "Signature expired — please try again" });
    return;
  }

  if (
    imagePath != null &&
    imagePath !== "" &&
    !/^\/objects\//.test(imagePath)
  ) {
    res.status(400).json({ error: "Invalid image path" });
    return;
  }

  const cleanName = clean(name, 80);
  const cleanDescription = clean(description, 1000);
  const cleanImagePath = imagePath && imagePath.length > 0 ? imagePath : null;

  // Recover the signer from the exact message they signed (raw, un-trimmed
  // values bind the signature to the submitted content).
  let signer: string;
  try {
    signer = await recoverMessageAddress({
      message: buildUpdateMessage({
        lockId,
        name: name ?? "",
        description: description ?? "",
        imagePath: imagePath ?? "",
        issuedAt,
      }),
      signature: signature as `0x${string}`,
    });
  } catch (err) {
    req.log.warn({ err }, "failed to recover signature");
    res.status(400).json({ error: "Invalid signature" });
    return;
  }

  // The on-chain lock owner is the source of truth for who may edit.
  let owner: `0x${string}`;
  try {
    const count = Number(
      await withRpcLimit(() =>
        publicClient.readContract({ ...locker, functionName: "locksCount" }),
      ),
    );
    if (lockId >= count) {
      res.status(404).json({ error: "Lock not found" });
      return;
    }
    const lock = (await withRpcLimit(() =>
      publicClient.readContract({
        ...locker,
        functionName: "getLock",
        args: [BigInt(lockId)],
      }),
    )) as OnChainLock;
    owner = lock.owner;
  } catch (err) {
    req.log.error({ err }, "failed to read lock owner");
    res.status(502).json({ error: "Failed to verify lock owner" });
    return;
  }

  if (signer.toLowerCase() !== owner.toLowerCase()) {
    res.status(401).json({ error: "Only the lock owner can edit this lock" });
    return;
  }

  // Anti-replay: a captured signature can't be reused to overwrite metadata,
  // because each accepted update must carry a strictly newer `issuedAt`.
  const existing = await db
    .select({ lastIssuedAt: lockMetadataTable.lastIssuedAt })
    .from(lockMetadataTable)
    .where(
      and(
        eq(lockMetadataTable.lockerAddress, LOCKER_ADDRESS),
        eq(lockMetadataTable.lockId, lockId),
      ),
    )
    .limit(1);
  if (
    existing[0]?.lastIssuedAt != null &&
    issuedAt <= existing[0].lastIssuedAt
  ) {
    res
      .status(409)
      .json({ error: "Stale update — please reload and try again" });
    return;
  }

  const ownerAddress = getAddress(owner);
  const updatedAt = new Date();
  await db
    .insert(lockMetadataTable)
    .values({
      lockerAddress: LOCKER_ADDRESS,
      lockId,
      ownerAddress,
      name: cleanName,
      description: cleanDescription,
      imagePath: cleanImagePath,
      lastIssuedAt: issuedAt,
    })
    .onConflictDoUpdate({
      target: [lockMetadataTable.lockerAddress, lockMetadataTable.lockId],
      set: {
        ownerAddress,
        name: cleanName,
        description: cleanDescription,
        imagePath: cleanImagePath,
        lastIssuedAt: issuedAt,
        updatedAt,
      },
    });

  invalidateLocksCache();

  res.json(
    UpdateLockMetadataResponse.parse({
      lockId,
      name: cleanName,
      description: cleanDescription,
      imageUrl: imageUrlFor(cleanImagePath),
      updatedAt: updatedAt.toISOString(),
    }),
  );
});

// Canonical message a commenter signs. MUST match the frontend exactly.
export function buildCommentMessage(params: {
  lockId: number;
  body: string;
  gifUrl: string;
  issuedAt: number;
}): string {
  return [
    "$LOSERS Locker — Post comment",
    "",
    `Lock ID: ${params.lockId}`,
    `Comment: ${params.body}`,
    `GIF: ${params.gifUrl}`,
    `Issued At: ${params.issuedAt}`,
  ].join("\n");
}

// Reject anything that looks like a link/URL in user text — the comment box is
// for words + GIFs, not a spam/phishing surface. This is a GENERAL domain
// detector (any `host.tld` where the TLD is 2+ letters), not a curated TLD
// list, so novel TLDs (.ai, .gg, .lol, …) can't slip through. A 2-letter
// minimum alphabetic TLD means hex addresses (`0x…`, no dots), decimals
// (`1.5`, `100.000`), and abbreviations (`U.S.`, `a.m.`, `e.g.`) are NOT
// flagged. GIFs come only from the trusted provider via the picker.
//
// MUST stay in sync with the client mirror in
// artifacts/losers/src/pages/locks.tsx (server is authoritative; client is UX).
const LINK_RE =
  /(?:\b(?:https?|ftp|mailto):)|(?:\bwww\.)|(?:\b[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,24}\b)/i;

function containsLink(text: string): boolean {
  return LINK_RE.test(text);
}

// Only allow GIF URLs from the trusted provider (GIPHY) so the GIF field can't
// be abused to embed arbitrary remote images / tracking pixels / spam links.
function isAllowedGifUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  const host = parsed.hostname.toLowerCase();
  return host === "giphy.com" || host.endsWith(".giphy.com");
}

async function lockCount(): Promise<number> {
  return Number(
    await withRpcLimit(() =>
      publicClient.readContract({ ...locker, functionName: "locksCount" }),
    ),
  );
}

// Max comments returned per lock (newest kept). Bounds payload + read cost so a
// spammed lock can't turn GET into a heavy/unbounded query.
const MAX_COMMENTS_RETURNED = 500;

// Lightweight in-memory sliding-window rate limit for comment posting, keyed by
// recovered author and by client IP. Best-effort (per-instance); the unique
// replay index is the hard guarantee, this just blunts rapid bot fan-out.
const COMMENT_RATE_WINDOW_MS = 60_000;
const COMMENT_RATE_MAX = 5;
const commentPostHits = new Map<string, number[]>();

// Detect a Postgres unique-constraint violation (SQLSTATE 23505). Drizzle wraps
// the underlying pg error, so the code can be on the error or any `cause` below.
function isUniqueViolation(err: unknown): boolean {
  let cur: unknown = err;
  for (let depth = 0; cur != null && depth < 5; depth++) {
    if (typeof cur === "object" && "code" in cur) {
      if ((cur as { code?: unknown }).code === "23505") return true;
    }
    cur =
      typeof cur === "object" && "cause" in cur
        ? (cur as { cause?: unknown }).cause
        : undefined;
  }
  return false;
}

function rateLimited(key: string): boolean {
  const now = Date.now();
  const recent = (commentPostHits.get(key) ?? []).filter(
    (t) => now - t < COMMENT_RATE_WINDOW_MS,
  );
  if (recent.length >= COMMENT_RATE_MAX) {
    commentPostHits.set(key, recent);
    return true;
  }
  recent.push(now);
  commentPostHits.set(key, recent);
  return false;
}

router.get("/locks/:lockId/comments", async (req, res) => {
  const lockId = Number(req.params.lockId);
  if (!Number.isInteger(lockId) || lockId < 0) {
    res.status(400).json({ error: "Invalid lock id" });
    return;
  }

  // Fetch the newest N (desc + limit) then present oldest-first, so a heavily
  // commented lock stays bounded without losing recent activity.
  const rows = (
    await db
      .select({
        id: lockCommentsTable.id,
        authorAddress: lockCommentsTable.authorAddress,
        body: lockCommentsTable.body,
        gifUrl: lockCommentsTable.gifUrl,
        createdAt: lockCommentsTable.createdAt,
      })
      .from(lockCommentsTable)
      .where(
        and(
          eq(lockCommentsTable.lockerAddress, LOCKER_ADDRESS),
          eq(lockCommentsTable.lockId, lockId),
        ),
      )
      .orderBy(desc(lockCommentsTable.id))
      .limit(MAX_COMMENTS_RETURNED)
  ).reverse();

  res.json(
    GetLockCommentsResponse.parse({
      lockId,
      comments: rows.map((r) => ({
        id: r.id,
        lockId,
        author: r.authorAddress,
        body: r.body,
        gifUrl: r.gifUrl,
        createdAt: r.createdAt.toISOString(),
      })),
      generatedAt: new Date().toISOString(),
    }),
  );
});

router.post("/locks/:lockId/comments", async (req, res) => {
  const lockId = Number(req.params.lockId);
  if (!Number.isInteger(lockId) || lockId < 0) {
    res.status(400).json({ error: "Invalid lock id" });
    return;
  }

  const parsed = PostLockCommentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }
  const { body, gifUrl, signature, issuedAt } = parsed.data;

  if (Math.abs(Date.now() - issuedAt) > SIG_FRESHNESS_MS) {
    res.status(400).json({ error: "Signature expired — please try again" });
    return;
  }

  const cleanBody = body.trim();
  // Empty string when no GIF — also the exact value bound into the signature.
  const rawGif = gifUrl ?? "";

  // A comment must carry either text or a GIF.
  if (cleanBody.length === 0 && rawGif.length === 0) {
    res.status(400).json({ error: "Comment cannot be empty" });
    return;
  }

  // No links in the text — keep the thread free of spam/phishing.
  if (containsLink(cleanBody)) {
    res.status(400).json({ error: "Links aren't allowed in comments." });
    return;
  }

  // A GIF, if present, must come from the trusted provider.
  if (rawGif.length > 0 && !isAllowedGifUrl(rawGif)) {
    res.status(400).json({ error: "Unsupported GIF source." });
    return;
  }

  // Recover the author from the exact message they signed. The raw (un-trimmed)
  // body binds the signature to the submitted text.
  let author: `0x${string}`;
  try {
    const signer = await recoverMessageAddress({
      message: buildCommentMessage({ lockId, body, gifUrl: rawGif, issuedAt }),
      signature: signature as `0x${string}`,
    });
    author = getAddress(signer);
  } catch (err) {
    req.log.warn({ err }, "failed to recover comment signature");
    res.status(400).json({ error: "Invalid signature" });
    return;
  }

  // Throttle rapid posting per recovered author and per client IP.
  const ip = req.ip ?? "unknown";
  if (rateLimited(`author:${author}`) || rateLimited(`ip:${ip}`)) {
    res
      .status(429)
      .json({ error: "Too many comments — slow down and try again shortly." });
    return;
  }

  // The lock must exist on this locker for a comment to attach to it.
  try {
    if (lockId >= (await lockCount())) {
      res.status(404).json({ error: "Lock not found" });
      return;
    }
  } catch (err) {
    req.log.error({ err }, "failed to verify lock exists");
    res.status(502).json({ error: "Failed to verify lock" });
    return;
  }

  let row: { id: number; createdAt: Date } | undefined;
  try {
    [row] = await db
      .insert(lockCommentsTable)
      .values({
        lockerAddress: LOCKER_ADDRESS,
        lockId,
        authorAddress: author,
        body: cleanBody,
        gifUrl: rawGif.length > 0 ? rawGif : null,
        issuedAt,
      })
      .returning({
        id: lockCommentsTable.id,
        createdAt: lockCommentsTable.createdAt,
      });
  } catch (err) {
    // Unique replay index violation (Postgres 23505): identical signed payload
    // re-submitted within the freshness window. Drizzle wraps the pg error, so
    // the `23505` code lives down the `cause` chain.
    if (isUniqueViolation(err)) {
      res.status(409).json({ error: "Duplicate comment" });
      return;
    }
    req.log.error({ err }, "failed to insert comment");
    res.status(500).json({ error: "Failed to save comment" });
    return;
  }

  if (!row) {
    res.status(500).json({ error: "Failed to save comment" });
    return;
  }

  res.json(
    PostLockCommentResponse.parse({
      id: row.id,
      lockId,
      author,
      body: cleanBody,
      gifUrl: rawGif.length > 0 ? rawGif : null,
      createdAt: row.createdAt.toISOString(),
    }),
  );
});

// --- GIF search (proxied through the server so the provider key stays secret) ---

interface GiphyImageVariant {
  url?: string;
  width?: string;
  height?: string;
}

interface GiphyItem {
  id?: string;
  images?: {
    fixed_height?: GiphyImageVariant;
    fixed_height_small?: GiphyImageVariant;
    downsized?: GiphyImageVariant;
  };
}

router.get("/gifs/search", async (req, res) => {
  const apiKey = process.env.GIPHY_API_KEY;
  if (!apiKey) {
    res.status(503).json({ error: "GIF search is not configured" });
    return;
  }

  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const limitRaw =
    typeof req.query.limit === "string" ? Number(req.query.limit) : NaN;
  const limit = Number.isFinite(limitRaw)
    ? Math.min(Math.max(Math.trunc(limitRaw), 1), 24)
    : 24;

  try {
    const endpoint = q
      ? "https://api.giphy.com/v1/gifs/search"
      : "https://api.giphy.com/v1/gifs/trending";
    const url = new URL(endpoint);
    url.searchParams.set("api_key", apiKey);
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("rating", "pg-13");
    if (q) url.searchParams.set("q", q);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    let upstream: Response;
    try {
      upstream = await fetch(url, { signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }

    if (!upstream.ok) {
      req.log.error({ status: upstream.status }, "giphy request failed");
      res.status(502).json({ error: "GIF search failed" });
      return;
    }

    const payload = (await upstream.json()) as { data?: GiphyItem[] };
    const gifs = (payload.data ?? [])
      .map((item) => {
        const images = item.images ?? {};
        const full = images.fixed_height ?? images.downsized;
        const preview =
          images.fixed_height_small ?? images.fixed_height ?? images.downsized;
        const url = full?.url;
        const previewUrl = preview?.url ?? url;
        if (!item.id || !url || !previewUrl) return null;
        return {
          id: item.id,
          url,
          previewUrl,
          width: Number(full?.width ?? 0) || 0,
          height: Number(full?.height ?? 0) || 0,
        };
      })
      .filter((g): g is NonNullable<typeof g> => g !== null)
      // Defense in depth: only surface URLs we'd accept on POST.
      .filter((g) => isAllowedGifUrl(g.url) && isAllowedGifUrl(g.previewUrl));

    res.json(SearchGifsResponse.parse({ gifs }));
  } catch (err) {
    req.log.error({ err }, "gif search error");
    res.status(502).json({ error: "GIF search failed" });
  }
});

export default router;
