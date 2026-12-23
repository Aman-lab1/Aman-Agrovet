import { and, asc, desc, eq, gte, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import {
  eggProductionRecords,
  eggSales,
  feedConsumptionRecords,
  feedStockEntries,
  flockBatches,
  houses,
} from '../db/schema/index.js';
import { shiftIsoDate } from '../utils/calculations.js';

/**
 * Number of days before a batch's housing date (`placementDate`) during which
 * incoming feed deliveries are attributed to that batch (pre-housing feed staging),
 * provided those dates do not overlap with a prior closed batch in the same house.
 */
export const PRE_HOUSING_FEED_BUFFER_DAYS = 3;

export interface HeStockSummary {
  totalHeProduced: number;
  totalHeDispatched: number;
  remainingHeStock: number;
}

export interface FeedStockSummaryItem {
  houseId: number;
  houseCode: string;
  houseName: string;
  birdSex: 'female' | 'male';
  hasInwardEntries: boolean;
  isClosedBatch: boolean;
  inwardKg: number;
  usedKg: number;
  remainingKg: number | null;
}

/**
 * Single source of truth for Hatching Egg (HE) cold-room balance.
 *
 * - Batch-scoped (`batchId` provided): returns lifetime totals for that batch regardless of status
 *   (active, depleted, or closed).
 * - Live farm/house mode (`batchId` omitted):
 *   - Produced HE comes from active batches only (non-voided).
 *   - Dispatched HE uses a LEFT JOIN on `flock_batches` so farm-wide dispatches (`batchId IS NULL`)
 *     are ALWAYS subtracted from live Remaining HE Stock, while dispatches explicitly linked to
 *     `status = 'closed'` historical batches are excluded.
 */
export async function getHeStockSummary(params: {
  houseId?: number | null;
  batchId?: number | null;
  includeClosed?: boolean;
} = {}): Promise<HeStockSummary> {
  const validHouseId =
    params.houseId && Number.isInteger(params.houseId) && params.houseId > 0
      ? params.houseId
      : null;
  const validBatchId =
    params.batchId && Number.isInteger(params.batchId) && params.batchId > 0
      ? params.batchId
      : null;
  const includeClosed = Boolean(params.includeClosed);

  if (validBatchId) {
    const prodConditions = [
      eq(eggProductionRecords.isDeleted, false),
      eq(eggProductionRecords.batchId, validBatchId),
    ];
    if (validHouseId) {
      prodConditions.push(eq(eggProductionRecords.houseId, validHouseId));
    }

    const salesConditions = [eq(eggSales.batchId, validBatchId)];
    if (validHouseId) {
      salesConditions.push(eq(eggSales.houseId, validHouseId));
    }

    const [[prodTotals], [salesTotals]] = await Promise.all([
      db
        .select({
          totalHeProduced: sql<number>`COALESCE(SUM(${eggProductionRecords.hatchingEggs}), 0)::int`,
        })
        .from(eggProductionRecords)
        .where(and(...prodConditions)),
      db
        .select({
          totalHeDispatched: sql<number>`COALESCE(SUM(${eggSales.quantity}), 0)::int`,
        })
        .from(eggSales)
        .where(and(...salesConditions)),
    ]);

    const totalHeProduced = Number(prodTotals?.totalHeProduced ?? 0);
    const totalHeDispatched = Number(salesTotals?.totalHeDispatched ?? 0);
    return {
      totalHeProduced,
      totalHeDispatched,
      remainingHeStock: totalHeProduced - totalHeDispatched,
    };
  }

  // Reports "All Batches" cumulative view: include both active and closed batches
  if (includeClosed) {
    const prodConditions = [eq(eggProductionRecords.isDeleted, false)];
    if (validHouseId) {
      prodConditions.push(eq(eggProductionRecords.houseId, validHouseId));
    }

    const salesConditions = [];
    if (validHouseId) {
      salesConditions.push(eq(eggSales.houseId, validHouseId));
    }

    const [[prodTotals], [salesTotals]] = await Promise.all([
      db
        .select({
          totalHeProduced: sql<number>`COALESCE(SUM(${eggProductionRecords.hatchingEggs}), 0)::int`,
        })
        .from(eggProductionRecords)
        .where(and(...prodConditions)),
      db
        .select({
          totalHeDispatched: sql<number>`COALESCE(SUM(${eggSales.quantity}), 0)::int`,
        })
        .from(eggSales)
        .where(salesConditions.length > 0 ? and(...salesConditions) : undefined),
    ]);

    const totalHeProduced = Number(prodTotals?.totalHeProduced ?? 0);
    const totalHeDispatched = Number(salesTotals?.totalHeDispatched ?? 0);
    return {
      totalHeProduced,
      totalHeDispatched,
      remainingHeStock: totalHeProduced - totalHeDispatched,
    };
  }

  const prodConditions = [
    eq(eggProductionRecords.isDeleted, false),
    eq(flockBatches.status, 'active'),
  ];
  if (validHouseId) {
    prodConditions.push(eq(eggProductionRecords.houseId, validHouseId));
  }

  // LEFT JOIN so farm-wide dispatches (batchId IS NULL) are always subtracted from live stock,
  // while dispatches explicitly linked to closed batches are excluded.
  const salesConditions = [
    or(isNull(eggSales.batchId), ne(flockBatches.status, 'closed'))!,
  ];
  if (validHouseId) {
    salesConditions.push(eq(eggSales.houseId, validHouseId));
  }

  const [[prodTotals], [salesTotals]] = await Promise.all([
    db
      .select({
        totalHeProduced: sql<number>`COALESCE(SUM(${eggProductionRecords.hatchingEggs}), 0)::int`,
      })
      .from(eggProductionRecords)
      .innerJoin(flockBatches, eq(eggProductionRecords.batchId, flockBatches.id))
      .where(and(...prodConditions)),
    db
      .select({
        totalHeDispatched: sql<number>`COALESCE(SUM(${eggSales.quantity}), 0)::int`,
      })
      .from(eggSales)
      .leftJoin(flockBatches, eq(eggSales.batchId, flockBatches.id))
      .where(and(...salesConditions)),
  ]);

  const totalHeProduced = Number(prodTotals?.totalHeProduced ?? 0);
  const totalHeDispatched = Number(salesTotals?.totalHeDispatched ?? 0);
  return {
    totalHeProduced,
    totalHeDispatched,
    remainingHeStock: totalHeProduced - totalHeDispatched,
  };
}

/**
 * Computes the effective inward feed date window for a specific batch.
 * Allows pre-housing deliveries up to PRE_HOUSING_FEED_BUFFER_DAYS (3 days) before
 * the batch's housing date (`placementDate`), clamped strictly after any prior closed
 * batch's `closedDate` in the same house so previous batches never bleed into this batch.
 */
export async function getBatchInwardDateWindow(batch: {
  id: number;
  houseId: number;
  placementDate: string;
  status: string;
  closedDate: string | null;
}): Promise<{ startDate: string; endDate: string | null }> {
  const priorClosedBatches = await db
    .select({
      closedDate: flockBatches.closedDate,
      placementDate: flockBatches.placementDate,
    })
    .from(flockBatches)
    .where(
      and(
        eq(flockBatches.houseId, batch.houseId),
        eq(flockBatches.status, 'closed'),
        ne(flockBatches.id, batch.id),
        lte(flockBatches.placementDate, batch.placementDate),
      ),
    )
    .orderBy(desc(flockBatches.closedDate), desc(flockBatches.placementDate))
    .limit(1);

  const preHousingStart = shiftIsoDate(batch.placementDate, -PRE_HOUSING_FEED_BUFFER_DAYS);
  const priorClosed = priorClosedBatches[0];
  const priorBoundary = priorClosed?.closedDate
    ? shiftIsoDate(priorClosed.closedDate, 1)
    : null;

  const startDate =
    priorBoundary && priorBoundary > preHousingStart ? priorBoundary : preHousingStart;
  const endDate = batch.status === 'closed' && batch.closedDate ? batch.closedDate : null;

  return { startDate, endDate };
}

/**
 * Batch-scoped Feed Stock summary (used by Reports when filtering by a specific batch).
 */
export async function getBatchFeedStockSummary(
  batchId: number,
): Promise<FeedStockSummaryItem[]> {
  const [batch] = await db
    .select({
      id: flockBatches.id,
      houseId: flockBatches.houseId,
      houseCode: houses.houseCode,
      houseName: houses.houseName,
      status: flockBatches.status,
      placementDate: flockBatches.placementDate,
      closedDate: flockBatches.closedDate,
    })
    .from(flockBatches)
    .innerJoin(houses, eq(flockBatches.houseId, houses.id))
    .where(eq(flockBatches.id, batchId))
    .limit(1);

  if (!batch) return [];

  const { startDate, endDate } = await getBatchInwardDateWindow(batch);

  const inwardConditions = [
    eq(feedStockEntries.houseId, batch.houseId),
    gte(feedStockEntries.entryDate, startDate),
  ];
  if (endDate) {
    inwardConditions.push(lte(feedStockEntries.entryDate, endDate));
  }

  const [inwardRows, usedRows] = await Promise.all([
    db
      .select({
        birdSex: feedStockEntries.birdSex,
        quantityKg: feedStockEntries.quantityKg,
      })
      .from(feedStockEntries)
      .where(and(...inwardConditions)),
    db
      .select({
        birdSex: feedConsumptionRecords.birdSex,
        quantityKg: feedConsumptionRecords.quantityKg,
      })
      .from(feedConsumptionRecords)
      .where(eq(feedConsumptionRecords.batchId, batch.id)),
  ]);

  const isClosedBatch = batch.status === 'closed';
  return (['female', 'male'] as const).map((birdSex) => {
    let inwardKgCents = 0;
    for (const r of inwardRows) {
      if (r.birdSex === birdSex) inwardKgCents += Math.round(Number(r.quantityKg) * 100);
    }
    let usedKgCents = 0;
    for (const r of usedRows) {
      if (r.birdSex === birdSex) usedKgCents += Math.round(Number(r.quantityKg) * 100);
    }
    const hasInwardEntries = inwardKgCents > 0;
    return {
      houseId: batch.houseId,
      houseCode: batch.houseCode,
      houseName: batch.houseName,
      birdSex,
      hasInwardEntries,
      isClosedBatch,
      inwardKg: Number((inwardKgCents / 100).toFixed(2)),
      usedKg: Number((usedKgCents / 100).toFixed(2)),
      remainingKg:
        !hasInwardEntries && isClosedBatch
          ? null
          : Number(((inwardKgCents - usedKgCents) / 100).toFixed(2)),
    };
  });
}

/**
 * Live Feed Stock balance by House & Bird Sex (used by Dashboard and live Feed Stock Summary).
 *
 * Scoping rules to prevent closed-batch inflation AND preserve pre-housing deliveries:
 * 1. Consumption (`usedKg`) always excludes `status = 'closed'` batches.
 * 2. Inward deliveries (`inwardKg`) are scoped per house:
 *    - Find the house's earliest active batch `placementDate` (if any) and latest closed batch
 *      `closedDate` (if any).
 *    - If the house has an active batch AND a prior closed batch: include inward entries on/after
 *      `max(activePlacementDate - 3 days, latestClosedDate + 1 day)`.
 *    - If the house has an active batch and NO prior closed batch: include inward entries on/after
 *      `activePlacementDate - 3 days` (or earlier only if no closed batch owns them — here we
 *      include all entries for that house when no closed batch exists so first-batch pre-staging
 *      is never dropped).
 *    - If the house has NO active batch but HAS a closed batch (between batches): include only
 *      inward entries strictly after `latestClosedDate` (pre-staging for the next batch).
 *    - If the house has neither active nor closed batches: include all inward entries for that house.
 */
export async function getLiveFeedStockByHouseSex(params: {
  houseId?: number | null;
} = {}): Promise<FeedStockSummaryItem[]> {
  const validHouseId =
    params.houseId && Number.isInteger(params.houseId) && params.houseId > 0
      ? params.houseId
      : null;

  const [activeHouses, allBatches, inwardRows, usedRows] = await Promise.all([
    db
      .select({
        id: houses.id,
        houseCode: houses.houseCode,
        houseName: houses.houseName,
      })
      .from(houses)
      .where(
        validHouseId
          ? and(eq(houses.isActive, true), eq(houses.id, validHouseId))
          : eq(houses.isActive, true),
      )
      .orderBy(asc(houses.houseCode), asc(houses.id)),
    db
      .select({
        houseId: flockBatches.houseId,
        status: flockBatches.status,
        placementDate: flockBatches.placementDate,
        closedDate: flockBatches.closedDate,
      })
      .from(flockBatches),
    db
      .select({
        houseId: feedStockEntries.houseId,
        entryDate: feedStockEntries.entryDate,
        birdSex: feedStockEntries.birdSex,
        quantityKg: feedStockEntries.quantityKg,
      })
      .from(feedStockEntries),
    db
      .select({
        houseId: feedConsumptionRecords.houseId,
        birdSex: feedConsumptionRecords.birdSex,
        quantityKg: feedConsumptionRecords.quantityKg,
      })
      .from(feedConsumptionRecords)
      .innerJoin(flockBatches, eq(feedConsumptionRecords.batchId, flockBatches.id))
      .where(ne(flockBatches.status, 'closed')),
  ]);

  // Determine per-house inward cutoff date (inclusive; null means include all entries)
  const houseInwardMinDate = new Map<number, string | null>();
  for (const house of activeHouses) {
    const houseBatches = allBatches.filter((b) => b.houseId === house.id);
    const activeBatchesForHouse = houseBatches.filter((b) => b.status === 'active');
    const closedBatchesForHouse = houseBatches.filter((b) => b.status === 'closed');

    const latestClosedDate = closedBatchesForHouse.reduce<string | null>((latest, b) => {
      const refDate = b.closedDate ?? b.placementDate;
      return !latest || refDate > latest ? refDate : latest;
    }, null);

    if (activeBatchesForHouse.length > 0) {
      if (!latestClosedDate) {
        // First/only batch in this house with no prior closed batch: keep all inward entries
        houseInwardMinDate.set(house.id, null);
      } else {
        const earliestActivePlacement = activeBatchesForHouse.reduce<string>(
          (min, b) => (b.placementDate < min ? b.placementDate : min),
          activeBatchesForHouse[0].placementDate,
        );
        const preHousingStart = shiftIsoDate(
          earliestActivePlacement,
          -PRE_HOUSING_FEED_BUFFER_DAYS,
        );
        const afterClosed = shiftIsoDate(latestClosedDate, 1);
        houseInwardMinDate.set(
          house.id,
          afterClosed > preHousingStart ? afterClosed : preHousingStart,
        );
      }
    } else if (latestClosedDate) {
      // Between batches: only count fresh deliveries strictly after the last closed batch
      houseInwardMinDate.set(house.id, shiftIsoDate(latestClosedDate, 1));
    } else {
      houseInwardMinDate.set(house.id, null);
    }
  }

  return activeHouses.flatMap((house) => {
    const minDate = houseInwardMinDate.get(house.id) ?? null;

    return (['female', 'male'] as const).map((birdSex) => {
      let inwardKgCents = 0;
      for (const r of inwardRows) {
        if (
          r.houseId === house.id &&
          r.birdSex === birdSex &&
          (minDate === null || r.entryDate >= minDate)
        ) {
          inwardKgCents += Math.round(Number(r.quantityKg) * 100);
        }
      }

      let usedKgCents = 0;
      for (const r of usedRows) {
        if (r.houseId === house.id && r.birdSex === birdSex) {
          usedKgCents += Math.round(Number(r.quantityKg) * 100);
        }
      }

      return {
        houseId: house.id,
        houseCode: house.houseCode,
        houseName: house.houseName,
        birdSex,
        hasInwardEntries: inwardKgCents > 0,
        isClosedBatch: false,
        inwardKg: Number((inwardKgCents / 100).toFixed(2)),
        usedKg: Number((usedKgCents / 100).toFixed(2)),
        remainingKg: Number(((inwardKgCents - usedKgCents) / 100).toFixed(2)),
      };
    });
  });
}
