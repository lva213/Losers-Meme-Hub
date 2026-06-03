import {
  pgTable,
  text,
  bigint,
  timestamp,
  serial,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// Public, visitor-supplied comments on a lock in a LosersTokenTimeLock contract.
// Like `lock_metadata`, lock ids are an index into a single contract's `locks`
// array and are NOT globally unique (a v2 locker restarts numbering at 0), so a
// comment is scoped by `(lockerAddress, lockId)`. Anyone with a wallet may
// comment on any existing lock — `authorAddress` is the address recovered
// server-side from the comment signature, so it is a verified identity, not a
// self-asserted one.
export const lockCommentsTable = pgTable(
  "lock_comments",
  {
    id: serial("id").primaryKey(),
    // Checksummed locker contract address this lock belongs to.
    lockerAddress: text("locker_address").notNull(),
    lockId: bigint("lock_id", { mode: "number" }).notNull(),
    // Checksummed wallet address recovered from the comment signature.
    authorAddress: text("author_address").notNull(),
    body: text("body").notNull(),
    // Optional GIF attached to the comment. Only ever a URL from a trusted GIF
    // provider (GIPHY) — validated server-side — never an arbitrary user link.
    gifUrl: text("gif_url"),
    // Unix-ms `issuedAt` from the signed message (kept for freshness/audit).
    issuedAt: bigint("issued_at", { mode: "number" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("lock_comments_locker_lock_idx").on(t.lockerAddress, t.lockId),
    // Anti-replay: a signed payload is uniquely identified by its locker, lock,
    // recovered author and `issuedAt`, so an identical re-submitted signature
    // (within the freshness window) collides here and is rejected.
    uniqueIndex("lock_comments_replay_idx").on(
      t.lockerAddress,
      t.lockId,
      t.authorAddress,
      t.issuedAt,
    ),
  ],
);

export type LockComment = typeof lockCommentsTable.$inferSelect;
