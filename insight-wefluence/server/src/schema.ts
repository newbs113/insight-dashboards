import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const campaigns = sqliteTable("campaigns", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  ratePer1000Idr: integer("rate_per_1000_idr").notNull(),
  deadlineDate: text("deadline_date").notNull(),
  withdrawalThresholdIdr: integer("withdrawal_threshold_idr").notNull(),
  verificationCode: text("verification_code"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const submissions = sqliteTable("submissions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id").notNull(),
  platform: text("platform").notNull(),
  handle: text("handle").notNull(),
  url: text("url").notNull().unique(),
  status: text("status").notNull(),
  verifiedViews: integer("verified_views").notNull().default(0),
  note: text("note"),
  submittedDate: text("submitted_date"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const snapshots = sqliteTable("snapshots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id").notNull(),
  checkedAt: integer("checked_at", { mode: "timestamp_ms" }).notNull(),
  totalVerifiedViews: integer("total_verified_views").notNull(),
  earningsIdr: integer("earnings_idr").notNull(),
  earningsIsEstimate: integer("earnings_is_estimate", { mode: "boolean" })
    .notNull()
    .default(true),
  approvedCount: integer("approved_count").notNull().default(0),
  pendingCount: integer("pending_count").notNull().default(0),
  rejectedCount: integer("rejected_count").notNull().default(0),
  // Remaining campaign budget as shown by Wefluence; null = not readable
  // in that check (never stored as 0).
  budgetRemainingPercent: integer("budget_remaining_percent"),
  budgetRemainingIdr: integer("budget_remaining_idr"),
  note: text("note"),
  source: text("source").notNull(),
});
