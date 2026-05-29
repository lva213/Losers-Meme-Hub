import { pgTable, text, bigint, timestamp } from "drizzle-orm/pg-core";

// Tracks how far the event indexer has scanned, keyed by indexer name, so a
// restart resumes instead of re-scanning from the deploy block.
export const indexerStateTable = pgTable("indexer_state", {
  key: text("key").primaryKey(),
  lastBlock: bigint("last_block", { mode: "number" }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export type IndexerState = typeof indexerStateTable.$inferSelect;
