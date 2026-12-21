import {
  boolean,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';
import { houses } from './houses.js';

export const userRoleEnum = pgEnum('user_role', ['owner', 'manager']);

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  username: varchar('username', { length: 64 }).notNull().unique(),
  fullName: varchar('full_name', { length: 120 }).notNull(),
  passcodeHash: text('passcode_hash').notNull(),
  role: userRoleEnum('role').notNull().default('manager'),
  defaultHouseId: integer('default_house_id').references(() => houses.id, {
    onDelete: 'set null',
  }),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
