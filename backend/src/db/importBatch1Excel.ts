import { and, eq, ilike, or, sql } from 'drizzle-orm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';
import { db, pool } from './index.js';
import {
  auditLogs,
  eggProductionRecords,
  eggSales,
  feedConsumptionRecords,
  flockBatches,
  houses,
  mortalityRecords,
  users,
} from './schema/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const EXCEL_PATH = path.resolve(__dirname, '../../../Batch -1 Laying Record.xlsx');

interface ParsedDailyRow {
  excelRowNumber: number;
  week: number;
  day: number;
  dateIso: string;
  openingFemales: number;
  femaleMortality: number;
  femaleCulls: number;
  openingMales: number;
  maleMortality: number;
  maleCulls: number;
  totalEggs: number;
  hatchingEggs: number;
  commercialEggs: number;
  jumboEggs: number;
  crackEggs: number;
  kachaEggs: number;
  femaleFeedGPerBird: number;
  maleFeedGPerBird: number;
  femaleFeedKg: number;
  maleFeedKg: number;
}

interface ExcelSummaryTotals {
  femaleMortality: number;
  femaleCulls: number;
  maleMortality: number;
  maleCulls: number;
  totalEggs: number;
  hatchingEggs: number;
  commercialEggs: number;
  jumboEggs: number;
  crackEggs: number;
  kachaEggs: number;
}

function toInt(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0;
  const num = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim());
  return Number.isFinite(num) ? Math.round(num) : 0;
}

function toFloat(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0;
  const num = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim());
  return Number.isFinite(num) ? num : 0;
}

function parseExcelDate(raw: unknown): string | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (!parsed || !parsed.y || !parsed.m || !parsed.d) return null;
    const yyyy = String(parsed.y).padStart(4, '0');
    const mm = String(parsed.m).padStart(2, '0');
    const dd = String(parsed.d).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    const ddmmyy = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(trimmed);
    if (ddmmyy) {
      const dd = ddmmyy[1].padStart(2, '0');
      const mm = ddmmyy[2].padStart(2, '0');
      const rawYear = ddmmyy[3];
      const yyyy = rawYear.length === 2 ? `20${rawYear}` : rawYear;
      return `${yyyy}-${mm}-${dd}`;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  }
  return null;
}

function parseDailySheet(): {
  rows: ParsedDailyRow[];
  excelSummary: ExcelSummaryTotals | null;
} {
  const workbook = XLSX.read(fs.readFileSync(EXCEL_PATH), {
    type: 'buffer',
    cellDates: false,
  });
  const sheet = workbook.Sheets['DAILY'];
  if (!sheet) {
    throw new Error(`Sheet "DAILY" not found in ${EXCEL_PATH}`);
  }

  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: true,
    defval: null,
  });

  const parsedRows: ParsedDailyRow[] = [];
  let excelSummary: ExcelSummaryTotals | null = null;

  for (let i = 3; i < rawRows.length; i += 1) {
    const r = rawRows[i];
    if (!Array.isArray(r) || r.length === 0) continue;

    const week = toInt(r[0]);
    const day = toInt(r[1]);
    const dateIso = parseExcelDate(r[2]);
    const openingFemales = toInt(r[3]);
    const femaleMortality = toInt(r[4]);
    const femaleCulls = toInt(r[5]);
    const openingMales = toInt(r[6]);
    const maleMortality = toInt(r[7]);
    const maleCulls = toInt(r[8]);
    const totalEggsCol = toInt(r[9]);
    const hatchingEggs = toInt(r[10]);
    const commercialEggs = toInt(r[11]);
    const jumboEggs = toInt(r[12]);
    const crackEggs = toInt(r[13]);
    const kachaEggs = toInt(r[14]);
    const femaleFeedGPerBird = toFloat(r[22]);
    const maleFeedGPerBird = toFloat(r[23]);

    // Detect the Excel totals summary row (no week/day/date, large totalEggs)
    if (!dateIso && week === 0 && totalEggsCol > 100000) {
      excelSummary = {
        femaleMortality,
        femaleCulls,
        maleMortality,
        maleCulls,
        totalEggs: totalEggsCol,
        hatchingEggs,
        commercialEggs,
        jumboEggs,
        crackEggs,
        kachaEggs,
      };
      continue;
    }

    if (!dateIso) continue;

    // Skip trailing empty/zero-active rows after flock closure
    const hasActivity =
      openingFemales > 0 ||
      openingMales > 0 ||
      totalEggsCol > 0 ||
      femaleMortality + femaleCulls + maleMortality + maleCulls > 0;
    if (!hasActivity) continue;

    const computedTotal =
      hatchingEggs + commercialEggs + jumboEggs + crackEggs + kachaEggs;
    const femaleFeedKg = Number(((femaleFeedGPerBird * openingFemales) / 1000).toFixed(2));
    const maleFeedKg = Number(((maleFeedGPerBird * openingMales) / 1000).toFixed(2));

    parsedRows.push({
      excelRowNumber: i + 1,
      week,
      day,
      dateIso,
      openingFemales,
      femaleMortality,
      femaleCulls,
      openingMales,
      maleMortality,
      maleCulls,
      totalEggs: computedTotal,
      hatchingEggs,
      commercialEggs,
      jumboEggs,
      crackEggs,
      kachaEggs,
      femaleFeedGPerBird,
      maleFeedGPerBird,
      femaleFeedKg,
      maleFeedKg,
    });
  }

  return { rows: parsedRows, excelSummary };
}

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const isCommit = args.has('--commit');

  console.log('\n=== AMAN Agrovet — Batch 1 Historical Excel Importer ===');
  console.log(`Source: ${EXCEL_PATH}`);
  console.log(`Mode:   ${isCommit ? 'COMMIT (will write to PostgreSQL)' : 'DRY-RUN (no database writes)'}`);

  const { rows, excelSummary } = parseDailySheet();
  if (rows.length === 0) {
    throw new Error('No valid daily rows parsed from sheet "DAILY".');
  }

  const parsedTotals = rows.reduce(
    (acc, r) => ({
      totalEggs: acc.totalEggs + r.totalEggs,
      hatchingEggs: acc.hatchingEggs + r.hatchingEggs,
      commercialEggs: acc.commercialEggs + r.commercialEggs,
      jumboEggs: acc.jumboEggs + r.jumboEggs,
      crackEggs: acc.crackEggs + r.crackEggs,
      kachaEggs: acc.kachaEggs + r.kachaEggs,
      femaleMortality: acc.femaleMortality + r.femaleMortality,
      femaleCulls: acc.femaleCulls + r.femaleCulls,
      maleMortality: acc.maleMortality + r.maleMortality,
      maleCulls: acc.maleCulls + r.maleCulls,
      femaleFeedKgCents: acc.femaleFeedKgCents + Math.round(r.femaleFeedKg * 100),
      maleFeedKgCents: acc.maleFeedKgCents + Math.round(r.maleFeedKg * 100),
    }),
    {
      totalEggs: 0,
      hatchingEggs: 0,
      commercialEggs: 0,
      jumboEggs: 0,
      crackEggs: 0,
      kachaEggs: 0,
      femaleMortality: 0,
      femaleCulls: 0,
      maleMortality: 0,
      maleCulls: 0,
      femaleFeedKgCents: 0,
      maleFeedKgCents: 0,
    },
  );

  const femaleFeedKgTotal = parsedTotals.femaleFeedKgCents / 100;
  const maleFeedKgTotal = parsedTotals.maleFeedKgCents / 100;
  const combinedFeedKgTotal = (parsedTotals.femaleFeedKgCents + parsedTotals.maleFeedKgCents) / 100;

  const firstRow = rows[0];
  const lastRow = rows[rows.length - 1];

  console.log(`\nParsed daily rows: ${rows.length}`);
  console.log(`Date range:        ${firstRow.dateIso} to ${lastRow.dateIso}`);
  console.log(
    `Feed totals (kg):  Female ${femaleFeedKgTotal.toFixed(2)} kg | Male ${maleFeedKgTotal.toFixed(2)} kg | Combined ${combinedFeedKgTotal.toFixed(2)} kg`,
  );

  // Reconciliation against Excel summary row
  const reconciliation = [
    { metric: 'Total Eggs', parsed: parsedTotals.totalEggs, excel: excelSummary?.totalEggs ?? null },
    { metric: 'Hatching (HE)', parsed: parsedTotals.hatchingEggs, excel: excelSummary?.hatchingEggs ?? null },
    { metric: 'Commercial', parsed: parsedTotals.commercialEggs, excel: excelSummary?.commercialEggs ?? null },
    { metric: 'Jumbo', parsed: parsedTotals.jumboEggs, excel: excelSummary?.jumboEggs ?? null },
    { metric: 'Crack', parsed: parsedTotals.crackEggs, excel: excelSummary?.crackEggs ?? null },
    { metric: 'Kacha', parsed: parsedTotals.kachaEggs, excel: excelSummary?.kachaEggs ?? null },
    { metric: 'Female Mortality', parsed: parsedTotals.femaleMortality, excel: excelSummary?.femaleMortality ?? null },
    { metric: 'Female Culls', parsed: parsedTotals.femaleCulls, excel: excelSummary?.femaleCulls ?? null },
    { metric: 'Male Mortality', parsed: parsedTotals.maleMortality, excel: excelSummary?.maleMortality ?? null },
    { metric: 'Male Culls', parsed: parsedTotals.maleCulls, excel: excelSummary?.maleCulls ?? null },
  ].map((row) => ({
    ...row,
    status: row.excel === null ? 'N/A' : row.parsed === row.excel ? 'MATCH' : `DIFF (${row.parsed - row.excel})`,
  }));

  console.log('\nReconciliation (Parsed vs. Excel Summary Row):');
  console.table(reconciliation);

  const hasMismatch = reconciliation.some((r) => r.status.startsWith('DIFF'));
  if (hasMismatch) {
    throw new Error('Reconciliation mismatch detected between parsed daily rows and Excel summary row. Aborting.');
  }

  console.log('\nSample Rows (First 2 & Last 2):');
  const samples = [rows[0], rows[1], rows[rows.length - 2], rows[rows.length - 1]].filter(Boolean);
  console.table(
    samples.map((s) => ({
      date: s.dateIso,
      wk: `${s.week}+${s.day}d`,
      openF: s.openingFemales,
      openM: s.openingMales,
      fMort: s.femaleMortality,
      fCull: s.femaleCulls,
      mMort: s.maleMortality,
      mCull: s.maleCulls,
      he: s.hatchingEggs,
      com: s.commercialEggs,
      jumbo: s.jumboEggs,
      crack: s.crackEggs,
      kacha: s.kachaEggs,
      total: s.totalEggs,
      fFeedKg: s.femaleFeedKg,
      mFeedKg: s.maleFeedKg,
    })),
  );

  if (!isCommit) {
    console.log('✓ Dry-run complete. Re-run with --commit to import into PostgreSQL.\n');
    return;
  }

  await db.transaction(async (tx) => {
    const [owner] = await tx
      .select({
        id: users.id,
        username: users.username,
        fullName: users.fullName,
      })
      .from(users)
      .where(eq(users.role, 'owner'))
      .limit(1);

    if (!owner) {
      throw new Error('No Business Owner account found in users table. Run db:seed first.');
    }

    // 1. Ensure House 1 exists with primary supervisor "Vinod"
    let [house1] = await tx
      .select()
      .from(houses)
      .where(or(eq(houses.houseCode, 'H-01'), eq(houses.houseName, 'House 1')))
      .limit(1);

    if (!house1) {
      [house1] = await tx
        .insert(houses)
        .values({
          houseCode: 'H-01',
          houseName: 'House 1',
          primarySupervisorName: 'Vinod',
          isActive: true,
          notes: 'Created during Batch 1 historical import',
          version: 1,
        })
        .returning();
      console.log(`Created House 1 (id=${house1.id}, supervisor=Vinod).`);
    } else if (house1.primarySupervisorName !== 'Vinod') {
      [house1] = await tx
        .update(houses)
        .set({
          primarySupervisorName: 'Vinod',
          updatedAt: new Date(),
        })
        .where(eq(houses.id, house1.id))
        .returning();
      console.log(`Updated House 1 (id=${house1.id}) supervisor to Vinod.`);
    }

    // 2. Link existing manager user "vinod" (if present) to House 1 without creating duplicates
    const [vinodUser] = await tx
      .select({ id: users.id, username: users.username })
      .from(users)
      .where(
        and(
          eq(users.role, 'manager'),
          or(eq(users.username, 'vinod'), ilike(users.fullName, '%vinod%')),
        ),
      )
      .limit(1);

    if (vinodUser) {
      await tx
        .update(users)
        .set({ defaultHouseId: house1.id, updatedAt: new Date() })
        .where(eq(users.id, vinodUser.id));
      console.log(`Linked existing manager "${vinodUser.username}" default_house_id -> House 1.`);
    }

    // 3. Guard against duplicate Batch 1 import
    const [existingBatch] = await tx
      .select({ id: flockBatches.id })
      .from(flockBatches)
      .where(and(eq(flockBatches.houseId, house1.id), eq(flockBatches.batchCode, 'Batch 1')))
      .limit(1);

    if (existingBatch) {
      throw new Error(
        `Batch 1 already exists in House 1 (id=${existingBatch.id}). Aborting to prevent duplicate import.`,
      );
    }

    // 4. Create closed Batch 1
    const [batch1] = await tx
      .insert(flockBatches)
      .values({
        houseId: house1.id,
        batchCode: 'Batch 1',
        placementDate: '2025-10-27',
        startingAgeWeeks: 25,
        initialFemales: 10275,
        initialMales: 980,
        status: 'closed',
        closedDate: lastRow.dateIso,
        notes: 'Imported from Batch -1 Laying Record.xlsx (Vencobb 430, closed batch)',
        version: 1,
      })
      .returning();

    // 5. Insert Egg Production records
    const eggInserts = rows.map((r) => ({
      houseId: house1.id,
      batchId: batch1.id,
      collectionDate: r.dateIso,
      hatchingEggs: r.hatchingEggs,
      commercialEggs: r.commercialEggs,
      jumboEggs: r.jumboEggs,
      crackEggs: r.crackEggs,
      kachaEggs: r.kachaEggs,
      rejectEggs: r.crackEggs + r.kachaEggs,
      notes: null,
      isDeleted: false,
      createdBy: owner.id,
      updatedBy: owner.id,
      version: 1,
    }));
    await tx.insert(eggProductionRecords).values(eggInserts);

    // 6. Insert Mortality & Culls records (rows with any depletion > 0)
    const mortInserts = rows
      .filter((r) => r.femaleMortality + r.femaleCulls + r.maleMortality + r.maleCulls > 0)
      .map((r) => ({
        houseId: house1.id,
        batchId: batch1.id,
        mortalityDate: r.dateIso,
        femalesCount: r.femaleMortality,
        malesCount: r.maleMortality,
        femaleCulls: r.femaleCulls,
        maleCulls: r.maleCulls,
        reasonCategory: 'Historical Import',
        notes: null,
        createdBy: owner.id,
        updatedBy: owner.id,
        version: 1,
      }));
    if (mortInserts.length > 0) {
      await tx.insert(mortalityRecords).values(mortInserts);
    }

    // 7. Insert Feed Consumption records (female & male separately in kg)
    const feedInserts: Array<{
      houseId: number;
      batchId: number;
      feedDate: string;
      birdSex: 'female' | 'male';
      feedType: string;
      quantity: string;
      quantityKg: string;
      unit: 'kg';
      notes: string | null;
      createdBy: number;
      updatedBy: number;
      version: number;
    }> = [];

    for (const r of rows) {
      if (r.femaleFeedKg > 0) {
        const kgStr = r.femaleFeedKg.toFixed(2);
        feedInserts.push({
          houseId: house1.id,
          batchId: batch1.id,
          feedDate: r.dateIso,
          birdSex: 'female',
          feedType: 'Female Breeder Feed',
          quantity: kgStr,
          quantityKg: kgStr,
          unit: 'kg',
          notes: `${r.femaleFeedGPerBird.toFixed(1)} g/bird`,
          createdBy: owner.id,
          updatedBy: owner.id,
          version: 1,
        });
      }
      if (r.maleFeedKg > 0) {
        const kgStr = r.maleFeedKg.toFixed(2);
        feedInserts.push({
          houseId: house1.id,
          batchId: batch1.id,
          feedDate: r.dateIso,
          birdSex: 'male',
          feedType: 'Male Breeder Feed',
          quantity: kgStr,
          quantityKg: kgStr,
          unit: 'kg',
          notes: `${r.maleFeedGPerBird.toFixed(1)} g/bird`,
          createdBy: owner.id,
          updatedBy: owner.id,
          version: 1,
        });
      }
    }
    if (feedInserts.length > 0) {
      await tx.insert(feedConsumptionRecords).values(feedInserts);
    }

    // 8. Verify DB sums inside transaction before committing
    const [dbEggs] = await tx
      .select({
        he: sql<number>`COALESCE(SUM(${eggProductionRecords.hatchingEggs}), 0)::int`,
        com: sql<number>`COALESCE(SUM(${eggProductionRecords.commercialEggs}), 0)::int`,
        jumbo: sql<number>`COALESCE(SUM(${eggProductionRecords.jumboEggs}), 0)::int`,
        crack: sql<number>`COALESCE(SUM(${eggProductionRecords.crackEggs}), 0)::int`,
        kacha: sql<number>`COALESCE(SUM(${eggProductionRecords.kachaEggs}), 0)::int`,
      })
      .from(eggProductionRecords)
      .where(eq(eggProductionRecords.batchId, batch1.id));

    if (
      dbEggs.he !== parsedTotals.hatchingEggs ||
      dbEggs.com !== parsedTotals.commercialEggs ||
      dbEggs.jumbo !== parsedTotals.jumboEggs ||
      dbEggs.crack !== parsedTotals.crackEggs ||
      dbEggs.kacha !== parsedTotals.kachaEggs
    ) {
      throw new Error('Post-insert DB egg sum verification failed. Rolling back transaction.');
    }

    // 8b. For closed historical batches with HE production and zero dispatch rows,
    // insert a matching closing reconciliation dispatch row so Remaining HE Stock = 0.
    let reconciledHeDispatched = 0;
    if (batch1.status === 'closed' && dbEggs.he > 0) {
      const [existingSalesCount] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(eggSales)
        .where(eq(eggSales.batchId, batch1.id));

      if (Number(existingSalesCount?.count ?? 0) === 0) {
        await tx.insert(eggSales).values({
          saleDate: batch1.closedDate ?? lastRow.dateIso,
          houseId: house1.id,
          batchId: batch1.id,
          quantity: dbEggs.he,
          vehicleNumber: null,
          buyerParty: 'Historical Bulk Dispatch',
          notes: 'Historical bulk dispatch — pre-app import',
          version: 1,
          createdBy: owner.id,
        });
        reconciledHeDispatched = dbEggs.he;
      }
    }

    // 9. Audit log entry
    await tx.insert(auditLogs).values({
      actorUserId: owner.id,
      actorUsername: owner.username,
      actorName: owner.fullName,
      action: 'CREATE',
      entityType: 'flock_batch',
      entityId: batch1.id,
      summaryText: `${owner.fullName} imported historical closed Batch 1 (${rows.length} daily records, ${parsedTotals.totalEggs.toLocaleString()} total eggs) into House 1`,
      previousValues: null,
      updatedValues: {
        batchCode: 'Batch 1',
        dateRange: `${firstRow.dateIso} to ${lastRow.dateIso}`,
        eggRows: eggInserts.length,
        mortalityRows: mortInserts.length,
        feedRows: feedInserts.length,
        totalEggs: parsedTotals.totalEggs,
        hatchingEggs: parsedTotals.hatchingEggs,
        reconciledHeDispatched,
      },
      reason: 'One-time historical Excel import (Batch -1 Laying Record.xlsx)',
    });

    console.log(
      `\n✓ Committed Batch 1 (id=${batch1.id}): ${eggInserts.length} egg rows, ${mortInserts.length} mortality rows, ${feedInserts.length} feed rows.\n`,
    );
  });
}

main()
  .catch((err) => {
    console.error('Import failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
