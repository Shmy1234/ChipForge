import {
  pgTable,
  text,
  boolean,
  timestamp,
  integer,
  jsonb,
} from "drizzle-orm/pg-core";
import type { Run } from "../../grid";
const id = () => text().primaryKey();
const date = () => timestamp({ withTimezone: true }).defaultNow().notNull();
export const user = pgTable("users", {
  id: id(),
  name: text().notNull(),
  email: text().unique().notNull(),
  emailVerified: boolean().default(false).notNull(),
  image: text(),
  createdAt: date(),
  updatedAt: date(),
});
const owner = () =>
  text()
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });
export const session = pgTable("sessions", {
  id: id(),
  userId: owner(),
  token: text().unique().notNull(),
  expiresAt: date(),
  ipAddress: text(),
  userAgent: text(),
  createdAt: date(),
  updatedAt: date(),
});
export const account = pgTable("accounts", {
  id: id(),
  userId: owner(),
  accountId: text().notNull(),
  providerId: text().notNull(),
  accessToken: text(),
  refreshToken: text(),
  idToken: text(),
  accessTokenExpiresAt: timestamp(),
  refreshTokenExpiresAt: timestamp(),
  scope: text(),
  password: text(),
  createdAt: date(),
  updatedAt: date(),
});
export const verification = pgTable("verification", {
  id: id(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: date(),
  createdAt: date(),
  updatedAt: date(),
});
export const workspaces = pgTable("workspaces", {
  id: owner().primaryKey(),
  reset: date(),
});
export const runs = pgTable("runs", {
  id: id(),
  data: jsonb().$type<Run>().notNull(),
});
export const items = pgTable("items", {
  id: id(),
  owner: owner(),
  name: text().notNull(),
  parent: text(),
  star: boolean().default(false).notNull(),
  run: jsonb().$type<Run>(),
  updated: date(),
});
export const usage = pgTable("usage", {
  id: id(),
  count: integer().default(1).notNull(),
  expires: date(),
});
export const devices = pgTable("devices", {
  id: id(),
  owner: owner(),
  expires: date(),
  paired: boolean().default(false).notNull(),
});
