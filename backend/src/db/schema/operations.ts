import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';
import { flockBatches, houses } from './houses.js';
import { users } from './users.js';

export const employeeStatusEnum = pgEnum('employee_status', ['active', 'inactive']);
export const attendanceStatusEnum = pgEnum('attendance_status', [
  'present',
  'half_day',
  'absent',
  'leave',
]);
export const feedUnitEnum = pgEnum('feed_unit', ['bags', 'kg']);
export const birdSexEnum = pgEnum('bird_sex', ['female', 'male']);

export const employees = pgTable('employees', {
  id: serial('id').primaryKey(),
  employeeCode: varchar('employee_code', { length: 32 }).notNull().unique(),
  fullName: varchar('full_name', { length: 120 }).notNull(),
  phone: varchar('phone', { length: 24 }),
  designation: varchar('designation', { length: 80 }).notNull(),
  assignedHouseId: integer('assigned_house_id').references(() => houses.id, {
    onDelete: 'set null',
  }),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  joiningDate: date('joining_date').notNull(),
  monthlySalary: numeric('monthly_salary', { precision: 12, scale: 2 }).notNull(),
  status: employeeStatusEnum('status').notNull().default('active'),
  deactivatedAt: timestamp('deactivated_at', { withTimezone: true }),
  version: integer('version').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const attendanceRecords = pgTable(
  'attendance_records',
  {
    id: serial('id').primaryKey(),
    employeeId: integer('employee_id')
      .notNull()
      .references(() => employees.id, { onDelete: 'restrict' }),
    houseId: integer('house_id').references(() => houses.id, { onDelete: 'set null' }),
    recordDate: date('record_date').notNull(),
    status: attendanceStatusEnum('status').notNull(),
    notes: text('notes'),
    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    updatedBy: integer('updated_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('attendance_employee_date_idx').on(table.employeeId, table.recordDate),
  ],
);

export const eggProductionRecords = pgTable(
  'egg_production_records',
  {
    id: serial('id').primaryKey(),
    houseId: integer('house_id')
      .notNull()
      .references(() => houses.id, { onDelete: 'restrict' }),
    batchId: integer('batch_id')
      .notNull()
      .references(() => flockBatches.id, { onDelete: 'restrict' }),
    collectionDate: date('collection_date').notNull(),
    hatchingEggs: integer('hatching_eggs').notNull(),
    commercialEggs: integer('commercial_eggs').notNull(),
    jumboEggs: integer('jumbo_eggs').notNull().default(0),
    crackEggs: integer('crack_eggs').notNull().default(0),
    kachaEggs: integer('kacha_eggs').notNull().default(0),
    rejectEggs: integer('reject_eggs').notNull().default(0),
    notes: text('notes'),
    isDeleted: boolean('is_deleted').notNull().default(false),
    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    updatedBy: integer('updated_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('egg_production_batch_date_idx').on(table.batchId, table.collectionDate),
    index('egg_production_house_date_idx').on(table.houseId, table.collectionDate),
  ],
);

export const eggSales = pgTable(
  'egg_sales',
  {
    id: serial('id').primaryKey(),
    saleDate: date('sale_date').notNull(),
    houseId: integer('house_id').references(() => houses.id, { onDelete: 'set null' }),
    batchId: integer('batch_id').references(() => flockBatches.id, { onDelete: 'set null' }),
    quantity: integer('quantity').notNull(),
    vehicleNumber: text('vehicle_number'),
    buyerParty: text('buyer_party'),
    notes: text('notes'),
    version: integer('version').notNull().default(1),
    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('egg_sales_quantity_positive', sql`${table.quantity} > 0`),
    index('egg_sales_batch_date_idx').on(table.batchId, table.saleDate),
    index('egg_sales_house_date_idx').on(table.houseId, table.saleDate),
  ],
);

export const feedConsumptionRecords = pgTable(
  'feed_consumption_records',
  {
    id: serial('id').primaryKey(),
    houseId: integer('house_id')
      .notNull()
      .references(() => houses.id, { onDelete: 'restrict' }),
    batchId: integer('batch_id')
      .notNull()
      .references(() => flockBatches.id, { onDelete: 'restrict' }),
    feedDate: date('feed_date').notNull(),
    birdSex: birdSexEnum('bird_sex').notNull().default('female'),
    feedType: varchar('feed_type', { length: 80 }).notNull(),
    quantity: numeric('quantity', { precision: 10, scale: 2 }).notNull(),
    quantityKg: numeric('quantity_kg', { precision: 10, scale: 2 }).notNull().default('0.00'),
    unit: feedUnitEnum('unit').notNull().default('kg'),
    notes: text('notes'),
    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    updatedBy: integer('updated_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('feed_consumption_batch_date_sex_idx').on(table.batchId, table.feedDate, table.birdSex),
    index('feed_consumption_house_date_idx').on(table.houseId, table.feedDate),
  ],
);

export const feedStockEntries = pgTable(
  'feed_stock_entries',
  {
    id: serial('id').primaryKey(),
    entryDate: date('entry_date').notNull(),
    houseId: integer('house_id')
      .notNull()
      .references(() => houses.id, { onDelete: 'restrict' }),
    birdSex: birdSexEnum('bird_sex').notNull(),
    feedType: varchar('feed_type', { length: 80 }).notNull(),
    quantity: numeric('quantity', { precision: 10, scale: 2 }).notNull(),
    quantityKg: numeric('quantity_kg', { precision: 10, scale: 2 }).notNull().default('0.00'),
    unit: feedUnitEnum('unit').notNull().default('kg'),
    notes: text('notes'),
    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    updatedBy: integer('updated_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('feed_stock_house_date_idx').on(table.houseId, table.entryDate),
  ],
);

export const mortalityRecords = pgTable(
  'mortality_records',
  {
    id: serial('id').primaryKey(),
    houseId: integer('house_id')
      .notNull()
      .references(() => houses.id, { onDelete: 'restrict' }),
    batchId: integer('batch_id')
      .notNull()
      .references(() => flockBatches.id, { onDelete: 'restrict' }),
    mortalityDate: date('mortality_date').notNull(),
    femalesCount: integer('females_count').notNull(),
    malesCount: integer('males_count').notNull(),
    femaleCulls: integer('female_culls').notNull().default(0),
    maleCulls: integer('male_culls').notNull().default(0),
    reasonCategory: varchar('reason_category', { length: 80 }).notNull(),
    notes: text('notes'),
    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    updatedBy: integer('updated_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('mortality_batch_date_idx').on(table.batchId, table.mortalityDate),
    index('mortality_house_date_idx').on(table.houseId, table.mortalityDate),
  ],
);
