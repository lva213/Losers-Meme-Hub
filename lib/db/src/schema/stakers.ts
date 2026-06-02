import { pgTable, text, bigint, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// Roster of addresses that have ever emitted a Staked event on the staking
// contract. Live balances/yield are read from chain at request time — this
// table only answers "who do we need to look up?" since the contract exposes
// no on-chain enumeration of stakers.
export const stakersTable = pgTable("stakers", {
  address: text("address").primaryKey(),
  firstSeenBlock: bigint("first_seen_block", { mode: "number" }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const insertStakerSchema = createInsertSchema(stakersTable).omit({
  createdAt: true,
});
export type InsertStaker = z.infer<typeof insertStakerSchema>;
export type Staker = typeof stakersTable.$inferSelect;
