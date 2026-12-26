import { and, eq, sql } from 'drizzle-orm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';
import '../config/env.js';
import { db, pool } from '../db/index.js';
import {
  auditLogs,
  eggProductionRecords,
  eggSales,
  feedConsumptionRecords,
  flockBatches,
  houses,
  mortalityRecords,
  users,
} from '../db/schema/index.js';
import { getHeStockSummary, getLiveFeedStockByHouseSex } from '../services/inventory.service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const EXCEL_PATH = path.resolve(__dirname, '../../../Batch -2 Laying Record.xls');

const EXPECTED_ROW_COUNT = 140;
const EXPECTED_FIRST_DATE = '2026-08-03';
const EXPECTED_LAST_DATE = '2026-12-20';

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
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const ddmmyy = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(trimmed);
    if (ddmmyy) {
      const dd = ddmmyy[1].padStart(2, '0');
      const mm = ddmmyy[2].padStart(2, '0');
      const rawYear = ddmmyy[3];
      const yyyy = rawYear.length === 2 ? `20${rawYear}` : rawYear;
      return `${yyyy}-${mm}-${dd}`;
    }
  }
  return null;
}

function parseBatch2DailyRows(): ParsedDailyRow[] {
  if (!fs.existsSync(EXCEL_PATH)) {
    throw new Error(`Excel file not found at ${EXCEL_PATH}`);
  }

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

  // Strictly Excel rows 4–143 (0-indexed 3..142) = 140 daily rows (2026-08-03 -> 2026-12-20)
  const parsed: ParsedDailyRow[] = [];
  for (let i = 3; i <= 142; i += 1) {
    const r = rawRows[i];
    if (!Array.isArray(r) || r.length === 0) {
      throw new Error(`Unexpected empty row at Excel row ${i + 1}`);
    }

    const week = toInt(r[0]);
    const day = toInt(r[1]);
    const dateIso = parseExcelDate(r[2]);
    if (!dateIso) {
      throw new Error(`Invalid or missing date at Excel row ${i + 1}: ${String(r[2])}`);
    }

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

    const computedTotal = hatchingEggs + commercialEggs + jumboEggs + crackEggs + kachaEggs;
    if (computedTotal !== totalEggsCol) {
      throw new Error(
        `Egg sum mismatch at Excel row ${i + 1} (${dateIso}): HE+Com+Jumbo+Crack+Kacha=${computedTotal} != Total Egg=${totalEggsCol}`,
      );
    }

    const femaleFeedKg = Number(((openingFemales * femaleFeedGPerBird) / 1000).toFixed(2));
    const maleFeedKg = Number(((openingMales * maleFeedGPerBird) / 1000).toFixed(2));

    parsed.push({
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

  if (parsed.length !== EXPECTED_ROW_COUNT) {
    throw new Error(`Expected ${EXPECTED_ROW_COUNT} daily rows, got ${parsed.length}`);
  }
  if (parsed[0].dateIso !== EXPECTED_FIRST_DATE) {
    throw new Error(
      `Expected first date ${EXPECTED_FIRST_DATE}, got ${parsed[0].dateIso}`,
    );
  }
  if (parsed[parsed.length - 1].dateIso !== EXPECTED_LAST_DATE) {
    throw new Error(
      `Expected last date ${EXPECTED_LAST_DATE}, got ${parsed[parsed.length - 1].dateIso}`,
    );
  }

  return parsed;
}

async function main(): Promise<void> {
  console.log('\n=== AMAN Agrovet — Batch 2 Active Import ===');
  console.log(`Source: ${EXCEL_PATH}`);

  const rows = parseBatch2DailyRows();

  const summary = await db.transaction(async (tx) => {
    const [owner] = await tx
      .select({ id: users.id, username: users.username, fullName: users.fullName })
      .from(users)
      .where(eq(users.role, 'owner'))
      .limit(1);

    if (!owner) {
      throw new Error('No owner user found in users table. Run db:seed first.');
    }

    // 1. Ensure House 2 (H-02) exists idempotently
    let [house2] = await tx
      .select()
      .from(houses)
      .where(eq(houses.houseCode, 'H-02'))
      .limit(1);

    let createdHouse = false;
    if (!house2) {
      const [insertedHouse] = await tx
        .insert(houses)
        .values({
          houseCode: 'H-02',
          houseName: 'House 2',
          primarySupervisorName: 'Anil',
          isActive: true,
          notes: 'Created during Batch 2 active import',
          version: 1,
        })
        .returning();
      house2 = insertedHouse;
      createdHouse = true;
    }

    // 2. Ensure active Batch 2 exists under House 2 idempotently
    let [batch2] = await tx
      .select()
      .from(flockBatches)
      .where(and(eq(flockBatches.houseId, house2.id), eq(flockBatches.batchCode, 'Batch 2')))
      .limit(1);

    let createdBatch = false;
    if (!batch2) {
      const [insertedBatch] = await tx
        .insert(flockBatches)
        .values({
          houseId: house2.id,
          batchCode: 'Batch 2',
          placementDate: '2026-08-03',
          startingAgeWeeks: 25,
          initialFemales: 10500,
          initialMales: 1040,
          status: 'active',
          closedDate: null,
          notes: 'Imported from Batch -2 Laying Record.xls (Vencobb 430, Winter Laying, active batch)',
          version: 1,
        })
        .returning();
      batch2 = insertedBatch;
      createdBatch = true;
    }

    // 3. Load existing dates for Batch 2 so re-running is strictly idempotent
    const [existingEggs, existingMort, existingFeed] = await Promise.all([
      tx
        .select({ date: eggProductionRecords.collectionDate })
        .from(eggProductionRecords)
        .where(
          and(
            eq(eggProductionRecords.batchId, batch2.id),
            eq(eggProductionRecords.isDeleted, false),
          ),
        ),
      tx
        .select({ date: mortalityRecords.mortalityDate })
        .from(mortalityRecords)
        .where(eq(mortalityRecords.batchId, batch2.id)),
      tx
        .select({
          date: feedConsumptionRecords.feedDate,
          birdSex: feedConsumptionRecords.birdSex,
        })
        .from(feedConsumptionRecords)
        .where(eq(feedConsumptionRecords.batchId, batch2.id)),
    ]);

    const existingEggDates = new Set(existingEggs.map((r) => r.date));
    const existingMortDates = new Set(existingMort.map((r) => r.date));
    const existingFeedKeys = new Set(existingFeed.map((r) => `${r.date}:${r.birdSex}`));

    const eggInserts = rows
      .filter((r) => !existingEggDates.has(r.dateIso))
      .map((r) => ({
        houseId: house2.id,
        batchId: batch2.id,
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

    if (eggInserts.length > 0) {
      await tx.insert(eggProductionRecords).values(eggInserts);
    }

    const mortInserts = rows
      .filter(
        (r) =>
          r.femaleMortality + r.femaleCulls + r.maleMortality + r.maleCulls > 0 &&
          !existingMortDates.has(r.dateIso),
      )
      .map((r) => ({
        houseId: house2.id,
        batchId: batch2.id,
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
      if (r.femaleFeedKg > 0 && !existingFeedKeys.has(`${r.dateIso}:female`)) {
        const kgStr = r.femaleFeedKg.toFixed(2);
        feedInserts.push({
          houseId: house2.id,
          batchId: batch2.id,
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
      if (r.maleFeedKg > 0 && !existingFeedKeys.has(`${r.dateIso}:male`)) {
        const kgStr = r.maleFeedKg.toFixed(2);
        feedInserts.push({
          houseId: house2.id,
          batchId: batch2.id,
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

    if (createdHouse || createdBatch || eggInserts.length > 0 || mortInserts.length > 0 || feedInserts.length > 0) {
      await tx.insert(auditLogs).values({
        actorUserId: owner.id,
        actorUsername: owner.username,
        actorName: owner.fullName,
        action: 'CREATE',
        entityType: 'flock_batch',
        entityId: batch2.id,
        summaryText: `${owner.fullName} imported active Batch 2 (${eggInserts.length} egg rows, ${mortInserts.length} mortality rows, ${feedInserts.length} feed rows) into House 2`,
        previousValues: null,
        updatedValues: {
          houseCode: house2.houseCode,
          batchCode: batch2.batchCode,
          dateRange: `${EXPECTED_FIRST_DATE} to ${EXPECTED_LAST_DATE}`,
          eggRowsInserted: eggInserts.length,
          mortalityRowsInserted: mortInserts.length,
          feedRowsInserted: feedInserts.length,
        },
        reason: 'Idempotent import from Batch -2 Laying Record.xls',
      });
    }

    return {
      house2Id: house2.id,
      batch2Id: batch2.id,
      createdHouse,
      createdBatch,
      eggRowsInserted: eggInserts.length,
      mortalityRowsInserted: mortInserts.length,
      feedRowsInserted: feedInserts.length,
    };
  });

  // Post-commit DB verification for Batch 2 AND Batch 1
  const [[b2Eggs], [b2Mort], b2FeedRows, [b1Batch], liveHe, liveFeed] = await Promise.all([
    db
      .select({
        rowCount: sql<number>`count(*)::int`,
        minDate: sql<string>`min(${eggProductionRecords.collectionDate})`,
        maxDate: sql<string>`max(${eggProductionRecords.collectionDate})`,
        he: sql<number>`coalesce(sum(${eggProductionRecords.hatchingEggs}), 0)::int`,
        com: sql<number>`coalesce(sum(${eggProductionRecords.commercialEggs}), 0)::int`,
        jumbo: sql<number>`coalesce(sum(${eggProductionRecords.jumboEggs}), 0)::int`,
        crack: sql<number>`coalesce(sum(${eggProductionRecords.crackEggs}), 0)::int`,
        kacha: sql<number>`coalesce(sum(${eggProductionRecords.kachaEggs}), 0)::int`,
      })
      .from(eggProductionRecords)
      .where(
        and(
          eq(eggProductionRecords.batchId, summary.batch2Id),
          eq(eggProductionRecords.isDeleted, false),
        ),
      ),
    db
      .select({
        fMort: sql<number>`coalesce(sum(${mortalityRecords.femalesCount}), 0)::int`,
        fCull: sql<number>`coalesce(sum(${mortalityRecords.femaleCulls}), 0)::int`,
        mMort: sql<number>`coalesce(sum(${mortalityRecords.malesCount}), 0)::int`,
        mCull: sql<number>`coalesce(sum(${mortalityRecords.maleCulls}), 0)::int`,
      })
      .from(mortalityRecords)
      .where(eq(mortalityRecords.batchId, summary.batch2Id)),
    db
      .select({
        birdSex: feedConsumptionRecords.birdSex,
        totalKg: sql<string>`coalesce(sum(${feedConsumptionRecords.quantityKg}), 0)::text`,
      })
      .from(feedConsumptionRecords)
      .where(eq(feedConsumptionRecords.batchId, summary.batch2Id))
      .groupBy(feedConsumptionRecords.birdSex),
    db
      .select({ id: flockBatches.id, batchCode: flockBatches.batchCode, status: flockBatches.status })
      .from(flockBatches)
      .where(eq(flockBatches.batchCode, 'Batch 1'))
      .limit(1),
    getHeStockSummary(),
    getLiveFeedStockByHouseSex(),
  ]);

  const b2TotalEggs = b2Eggs.he + b2Eggs.com + b2Eggs.jumbo + b2Eggs.crack + b2Eggs.kacha;
  const b2HePct = b2TotalEggs > 0 ? ((b2Eggs.he / b2TotalEggs) * 100).toFixed(2) : '0.00';
  const b2FemaleFeedKg = Number(b2FeedRows.find((r) => r.birdSex === 'female')?.totalKg ?? 0);
  const b2MaleFeedKg = Number(b2FeedRows.find((r) => r.birdSex === 'male')?.totalKg ?? 0);
  const b2TotalFeedKg = Number((b2FemaleFeedKg + b2MaleFeedKg).toFixed(2));

  const batch1Summary = b1Batch ? await getHeStockSummary({ batchId: b1Batch.id }) : null;
  const [b1SalesCount] = b1Batch
    ? await db
        .select({ count: sql<number>`count(*)::int` })
        .from(eggSales)
        .where(eq(eggSales.batchId, b1Batch.id))
    : [null];

  console.log(
    JSON.stringify(
      {
        importResult: summary,
        batch2Verification: {
          rowCount: b2Eggs.rowCount,
          dateRange: `${b2Eggs.minDate} -> ${b2Eggs.maxDate}`,
          liveFemales: 10500 - (b2Mort.fMort + b2Mort.fCull),
          liveMales: 1040 - (b2Mort.mMort + b2Mort.mCull),
          mortalityAndCulls: b2Mort,
          eggs: {
            totalEggs: b2TotalEggs,
            he: b2Eggs.he,
            hePct: `${b2HePct}%`,
            com: b2Eggs.com,
            jumbo: b2Eggs.jumbo,
            crack: b2Eggs.crack,
            kacha: b2Eggs.kacha,
          },
          feedKg: {
            femaleKg: Number(b2FemaleFeedKg.toFixed(2)),
            maleKg: Number(b2MaleFeedKg.toFixed(2)),
            totalKg: b2TotalFeedKg,
          },
        },
        batch1Verification: {
          batch: b1Batch,
          eggSalesRows: b1SalesCount?.count ?? 0,
          heSummary: batch1Summary,
        },
        liveDashboardStock: {
          heStock: liveHe,
          feedStockHouse2: liveFeed.filter((f) => f.houseCode === 'H-02'),
        },
      },
      null,
      2,
    ),
  );
}

main()
  .catch((err) => {
    console.error('\n✗ Batch 2 import failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
