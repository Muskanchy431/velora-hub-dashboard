import { decimal, index, int, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Normalized customer records imported from a connected customer-data provider.
 * The API adapter is expected to upsert by externalId; credentials never enter this table.
 */
export const customerProfiles = mysqlTable("customer_profiles", {
  id: int("id").autoincrement().primaryKey(),
  externalId: varchar("externalId", { length: 128 }).notNull().unique(),
  name: varchar("name", { length: 160 }).notNull(),
  email: varchar("email", { length: 320 }),
  segment: varchar("segment", { length: 96 }).notNull(),
  lifecycleStage: varchar("lifecycleStage", { length: 96 }),
  riskScore: decimal("riskScore", { precision: 5, scale: 2 }).notNull(),
  customerLifetimeValue: decimal("customerLifetimeValue", { precision: 14, scale: 2 }),
  primarySignal: varchar("primarySignal", { length: 255 }),
  sourceUpdatedAt: timestamp("sourceUpdatedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => [index("customer_profiles_risk_idx").on(table.riskScore), index("customer_profiles_segment_idx").on(table.segment)]);

/**
 * Metadata for live sources. Tokens remain in deployment secrets rather than database rows.
 */
export const dataSources = mysqlTable("data_sources", {
  id: int("id").autoincrement().primaryKey(),
  provider: varchar("provider", { length: 96 }).notNull(),
  baseUrl: varchar("baseUrl", { length: 512 }).notNull(),
  status: mysqlEnum("status", ["pending", "connected", "error", "disabled"]).default("pending").notNull(),
  lastSyncedAt: timestamp("lastSyncedAt"),
  lastError: text("lastError"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type CustomerProfile = typeof customerProfiles.$inferSelect;
export type InsertCustomerProfile = typeof customerProfiles.$inferInsert;
export type DataSource = typeof dataSources.$inferSelect;

/**
 * A user-owned dataset is the single source of truth for dashboard calculations.
 * Source file bytes live in S3; this table stores only metadata and analytical state.
 */
export const datasets = mysqlTable("datasets", {
  id: int("id").autoincrement().primaryKey(),
  ownerOpenId: varchar("ownerOpenId", { length: 64 }).notNull(),
  name: varchar("name", { length: 180 }).notNull(),
  fileKey: varchar("fileKey", { length: 512 }).notNull(),
  fileUrl: varchar("fileUrl", { length: 768 }).notNull(),
  fileType: varchar("fileType", { length: 120 }).notNull(),
  status: mysqlEnum("status", ["profiling", "ready_for_mapping", "confirmed", "failed", "archived"]).default("profiling").notNull(),
  rowCount: int("rowCount").default(0).notNull(),
  columnProfileJson: text("columnProfileJson"),
  mappingJson: text("mappingJson"),
  qualityReportJson: text("qualityReportJson"),
  readinessJson: text("readinessJson"),
  activeAt: timestamp("activeAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => [index("datasets_owner_status_idx").on(table.ownerOpenId, table.status)]);

/** Normalized row payloads for the selected dataset; no source file bytes are stored here. */
export const datasetRows = mysqlTable("dataset_rows", {
  id: int("id").autoincrement().primaryKey(),
  datasetId: int("datasetId").notNull(),
  rowIndex: int("rowIndex").notNull(),
  dataJson: text("dataJson").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [index("dataset_rows_dataset_idx").on(table.datasetId), uniqueIndex("dataset_rows_dataset_row_unique").on(table.datasetId, table.rowIndex)]);

/** Dataset-scoped customer entities derived from the user's confirmed column mapping. */
export const datasetCustomerProfiles = mysqlTable("dataset_customer_profiles", {
  id: int("id").autoincrement().primaryKey(),
  datasetId: int("datasetId").notNull(),
  externalId: varchar("externalId", { length: 128 }).notNull(),
  name: varchar("name", { length: 160 }),
  email: varchar("email", { length: 320 }),
  segment: varchar("segment", { length: 96 }),
  region: varchar("region", { length: 96 }),
  lifecycleStage: varchar("lifecycleStage", { length: 96 }),
  churned: varchar("churned", { length: 24 }),
  riskScore: decimal("riskScore", { precision: 5, scale: 2 }),
  revenue: decimal("revenue", { precision: 14, scale: 2 }),
  orderCount: int("orderCount").default(0).notNull(),
  firstObservedAt: timestamp("firstObservedAt"),
  lastObservedAt: timestamp("lastObservedAt"),
  primarySignal: varchar("primarySignal", { length: 255 }),
  sourceRecordCount: int("sourceRecordCount").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => [
  index("dataset_customer_profiles_dataset_idx").on(table.datasetId),
  index("dataset_customer_profiles_risk_idx").on(table.datasetId, table.riskScore),
  uniqueIndex("dataset_customer_profiles_dataset_external_unique").on(table.datasetId, table.externalId),
]);

export type Dataset = typeof datasets.$inferSelect;
export type DatasetRow = typeof datasetRows.$inferSelect;
export type DatasetCustomerProfile = typeof datasetCustomerProfiles.$inferSelect;
