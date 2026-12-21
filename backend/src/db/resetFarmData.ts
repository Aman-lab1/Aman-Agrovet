import { count, eq, sql } from 'drizzle-orm';
import { db, pool } from './index.js';
import {
  auditLogs,
  eggProductionRecords,
  eggSales,
  feedConsumptionRecords,
  feedStockEntries,
  flockBatches,
  houses,
  mortalityRecords,
  users,
} from './schema/index.js';

interface TableCounts {
  egg_sales: number;
  egg_production_records: number;
  mortality_records: number;
  feed_consumption_records: number;
  feed_stock_entries: number;
  flock_batches: number;
  houses: number;
  audit_logs: number;
  users_owner: number;
  users_manager: number;
}

async function getCounts(): Promise<TableCounts> {
  const [
    [sales],
    [eggs],
    [mort],
    [feedUsed],
    [feedStock],
    [batches],
    [houseRows],
    [audits],
    [owners],
    [managers],
  ] = await Promise.all([
    db.select({ n: count() }).from(eggSales),
    db.select({ n: count() }).from(eggProductionRecords),
    db.select({ n: count() }).from(mortalityRecords),
    db.select({ n: count() }).from(feedConsumptionRecords),
    db.select({ n: count() }).from(feedStockEntries),
    db.select({ n: count() }).from(flockBatches),
    db.select({ n: count() }).from(houses),
    db.select({ n: count() }).from(auditLogs),
    db.select({ n: count() }).from(users).where(eq(users.role, 'owner')),
    db.select({ n: count() }).from(users).where(eq(users.role, 'manager')),
  ]);

  return {
    egg_sales: Number(sales.n),
    egg_production_records: Number(eggs.n),
    mortality_records: Number(mort.n),
    feed_consumption_records: Number(feedUsed.n),
    feed_stock_entries: Number(feedStock.n),
    flock_batches: Number(batches.n),
    houses: Number(houseRows.n),
    audit_logs: Number(audits.n),
    users_owner: Number(owners.n),
    users_manager: Number(managers.n),
  };
}

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const confirmed = args.has('--confirm');
  const includeManagers = args.has('--include-managers');

  if (!confirmed) {
    console.error('\n[REFUSED] Safe Test-Data Wipe requires the explicit --confirm flag.');
    console.error('Usage:');
    console.error('  npm --workspace=backend run db:reset-farm -- --confirm');
    console.error('  npm --workspace=backend run db:reset-farm -- --confirm --include-managers\n');
    process.exitCode = 1;
    return;
  }

  console.log('\n=== AMAN Agrovet — Safe Test-Data Wipe ===');
  console.log(`Include manager accounts: ${includeManagers ? 'YES' : 'NO (preserving managers)'}`);

  const before = await getCounts();
  console.log('\nRow counts BEFORE wipe:');
  console.table(before);

  await db.transaction(async (tx) => {
    // Detach default_house_id on all users before removing houses
    await tx.update(users).set({ defaultHouseId: null, updatedAt: new Date() });

    // Delete in strict FK-safe child-to-parent order
    await tx.delete(eggSales);
    await tx.delete(eggProductionRecords);
    await tx.delete(mortalityRecords);
    await tx.delete(feedConsumptionRecords);
    await tx.delete(feedStockEntries);
    await tx.delete(flockBatches);
    await tx.delete(houses);
    await tx.delete(auditLogs);

    if (includeManagers) {
      await tx.delete(users).where(eq(users.role, 'manager'));
    }

    // Reset serial ID sequences cleanly
    const tablesToReset = [
      'egg_sales',
      'egg_production_records',
      'mortality_records',
      'feed_consumption_records',
      'feed_stock_entries',
      'flock_batches',
      'houses',
      'audit_logs',
    ];
    for (const tableName of tablesToReset) {
      await tx.execute(
        sql.raw(`SELECT setval(pg_get_serial_sequence('public.${tableName}', 'id'), 1, false)`),
      );
    }
  });

  const after = await getCounts();
  console.log('\nRow counts AFTER wipe:');
  console.table(after);
  console.log('✓ Test data wipe completed cleanly. Owner account preserved.\n');
}

main()
  .catch((err) => {
    console.error('Reset failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
