import { pgTable, serial, varchar, text, timestamp, integer, jsonb, uniqueIndex, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const profiles = pgTable(
  'profiles',
  {
    id: serial('id').primaryKey(),
    pseudo: varchar('pseudo', { length: 24 }).notNull(),
    pinHash: text('pin_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    failedAttempts: integer('failed_attempts').notNull().default(0),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
  },
  (t) => [uniqueIndex('profiles_pseudo_lower_idx').on(sql`lower(${t.pseudo})`)],
);

export const sessions = pgTable(
  'sessions',
  {
    tokenHash: varchar('token_hash', { length: 64 }).primaryKey(),
    profileId: integer('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [index('sessions_profile_idx').on(t.profileId)],
);

export const saves = pgTable(
  'saves',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
    lotId: varchar('lot_id', { length: 40 }).notNull(),
    familyName: varchar('family_name', { length: 120 }).notNull(),
    money: integer('money').notNull().default(0),
    day: integer('day').notNull().default(0),
    members: integer('members').notNull().default(1),
    revision: integer('revision').notNull().default(1),
    state: jsonb('state').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('saves_profile_lot_idx').on(t.profileId, t.lotId)],
);
