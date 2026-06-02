import {
  pgTable,
  text,
  bigint,
  timestamp,
  primaryKey,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// Off-chain, owner-supplied metadata for a lock in a LosersTokenTimeLock
// contract. Lock ids are an index into a single contract's `locks` array, so
// they are NOT globally unique — the v2 locker restarts numbering at 0 and would
// collide with v1 ids. The row is therefore keyed by `(lockerAddress, lockId)`
// so each locker deployment has its own metadata namespace. The on-chain `owner`
// is the source of truth for who may edit a row — writes are gated by a wallet
// signature recovered server-side and checked against `getLock(lockId).owner`,
// so `ownerAddress` here is just a denormalized record of the signer at write
// time.
export const lockMetadataTable = pgTable(
  "lock_metadata",
  {
    // Checksummed locker contract address this lock belongs to.
    lockerAddress: text("locker_address").notNull(),
    lockId: bigint("lock_id", { mode: "number" }).notNull(),
    ownerAddress: text("owner_address").notNull(),
    name: text("name"),
    description: text("description"),
    imagePath: text("image_path"),
    // Unix-ms `issuedAt` of the last accepted update. Enforced to be strictly
    // increasing so a captured signature can't be replayed to overwrite metadata
    // within the freshness window.
    lastIssuedAt: bigint("last_issued_at", { mode: "number" }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.lockerAddress, t.lockId] })],
);

export const insertLockMetadataSchema = createInsertSchema(
  lockMetadataTable,
).omit({
  updatedAt: true,
});
export type InsertLockMetadata = z.infer<typeof insertLockMetadataSchema>;
export type LockMetadata = typeof lockMetadataTable.$inferSelect;
