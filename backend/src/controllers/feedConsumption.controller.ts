import { and, desc, eq, gte, inArray, lt, lte, sql } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.js';
import {
  feedConsumptionRecords,
  flockBatches,
  houses,
  mortalityRecords,
} from '../db/schema/index.js';
import { HttpError } from '../middleware/errorHandler.js';
import { writeAuditLog } from '../services/audit.service.js';
import {
  assertActiveBatch,
  assertIsoDate,
  assertManagerHouseAccess,
  assertManagerTodayOnly,
  assertNotFutureDate,
  assertOnOrAfterHousingDate,
  assertSafeDecimalKg,
  parseOptionalIsoDate,
  sanitizeOptionalText,
} from '../utils/validation.js';

function normalizeQuantityKg(value: unknown): string {
  return assertSafeDecimalKg(value, 'Feed quantity (kg)');
}

function parseBirdSex(value: unknown): 'female' | 'male' | null {
  return value === 'female' ? 'female' : value === 'male' ? 'male' : null;
}

function computeGramsPerBird(feedGivenKg: number, openingLiveBirds: number): number {
  if (openingLiveBirds <= 0) return 0;
  return Number(((feedGivenKg * 1000) / openingLiveBirds).toFixed(2));
}

export async function listFeedConsumption(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const houseId = req.query.houseId ? Number(req.query.houseId) : null;
    const batchId = req.query.batchId ? Number(req.query.batchId) : null;
    const birdSex = parseBirdSex(req.query.birdSex);
    const startDate = parseOptionalIsoDate(req.query.startDate, 'startDate');
    const endDate = parseOptionalIsoDate(req.query.endDate, 'endDate');

    const conditions = [];
    if (houseId && Number.isInteger(houseId) && houseId > 0) {
      conditions.push(eq(feedConsumptionRecords.houseId, houseId));
    }
    if (batchId && Number.isInteger(batchId) && batchId > 0) {
      conditions.push(eq(feedConsumptionRecords.batchId, batchId));
    } else {
      // All Batches view strictly scopes to active batches only
      conditions.push(eq(flockBatches.status, 'active'));
    }
    if (birdSex) {
      conditions.push(eq(feedConsumptionRecords.birdSex, birdSex));
    }
    if (startDate) {
      conditions.push(gte(feedConsumptionRecords.feedDate, startDate));
    }
    if (endDate) {
      conditions.push(lte(feedConsumptionRecords.feedDate, endDate));
    }

    const rows = await db
      .select({
        id: feedConsumptionRecords.id,
        houseId: feedConsumptionRecords.houseId,
        houseName: houses.houseName,
        batchId: feedConsumptionRecords.batchId,
        batchCode: flockBatches.batchCode,
        initialFemales: flockBatches.initialFemales,
        initialMales: flockBatches.initialMales,
        feedDate: feedConsumptionRecords.feedDate,
        birdSex: feedConsumptionRecords.birdSex,
        feedType: feedConsumptionRecords.feedType,
        quantityKg: feedConsumptionRecords.quantityKg,
        quantity: feedConsumptionRecords.quantity,
        unit: feedConsumptionRecords.unit,
        notes: feedConsumptionRecords.notes,
        version: feedConsumptionRecords.version,
        createdAt: feedConsumptionRecords.createdAt,
        updatedAt: feedConsumptionRecords.updatedAt,
      })
      .from(feedConsumptionRecords)
      .innerJoin(houses, eq(feedConsumptionRecords.houseId, houses.id))
      .innerJoin(flockBatches, eq(feedConsumptionRecords.batchId, flockBatches.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(feedConsumptionRecords.feedDate), desc(feedConsumptionRecords.id));

    // Fetch mortality & culls scoped to matching batches and strictly before maxFeedDate,
    // pre-indexed with prefix sums (O((N + M) log M) instead of O(N * M)).
    const batchIds = Array.from(new Set(rows.map((r) => r.batchId)));
    const maxFeedDate = rows.reduce<string>(
      (maxDate, r) => (r.feedDate > maxDate ? r.feedDate : maxDate),
      '',
    );

    const depletionPrefixByBatch = new Map<
      number,
      Array<{ date: string; cumFemale: number; cumMale: number }>
    >();

    if (batchIds.length > 0 && maxFeedDate) {
      const scopedMortality = await db
        .select({
          batchId: mortalityRecords.batchId,
          mortalityDate: mortalityRecords.mortalityDate,
          femalesCount: mortalityRecords.femalesCount,
          femaleCulls: mortalityRecords.femaleCulls,
          malesCount: mortalityRecords.malesCount,
          maleCulls: mortalityRecords.maleCulls,
        })
        .from(mortalityRecords)
        .where(
          and(
            inArray(mortalityRecords.batchId, batchIds),
            lt(mortalityRecords.mortalityDate, maxFeedDate),
          ),
        );

      const byBatchDate = new Map<number, Map<string, { f: number; m: number }>>();
      for (const m of scopedMortality) {
        let dateMap = byBatchDate.get(m.batchId);
        if (!dateMap) {
          dateMap = new Map<string, { f: number; m: number }>();
          byBatchDate.set(m.batchId, dateMap);
        }
        const curr = dateMap.get(m.mortalityDate) ?? { f: 0, m: 0 };
        curr.f += m.femalesCount + m.femaleCulls;
        curr.m += m.malesCount + m.maleCulls;
        dateMap.set(m.mortalityDate, curr);
      }

      for (const [bId, dateMap] of byBatchDate.entries()) {
        const sortedDates = Array.from(dateMap.keys()).sort();
        let runF = 0;
        let runM = 0;
        const prefix = sortedDates.map((d) => {
          const entry = dateMap.get(d)!;
          runF += entry.f;
          runM += entry.m;
          return { date: d, cumFemale: runF, cumMale: runM };
        });
        depletionPrefixByBatch.set(bId, prefix);
      }
    }

    const getPriorDepletion = (
      bId: number,
      targetDate: string,
      sex: 'female' | 'male',
    ): number => {
      const prefix = depletionPrefixByBatch.get(bId);
      if (!prefix || prefix.length === 0) return 0;
      let lo = 0;
      let hi = prefix.length - 1;
      let ans = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (prefix[mid].date < targetDate) {
          ans = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      if (ans < 0) return 0;
      return sex === 'female' ? prefix[ans].cumFemale : prefix[ans].cumMale;
    };

    // Aggregate same-day entries per (batchId, feedDate, birdSex) so multiple entries
    // on the same date (e.g. morning + afternoon) never halve g/bird.
    const dailyKgCentsByKey = new Map<string, number>();
    for (const row of rows) {
      const key = `${row.batchId}:${row.feedDate}:${row.birdSex}`;
      const prev = dailyKgCentsByKey.get(key) ?? 0;
      dailyKgCentsByKey.set(key, prev + Math.round(Number(row.quantityKg) * 100));
    }

    let totalKgCents = 0;
    const records = rows.map((row) => {
      const feedGivenKg = Number(row.quantityKg);
      totalKgCents += Math.round(feedGivenKg * 100);

      const priorDepletion = getPriorDepletion(row.batchId, row.feedDate, row.birdSex);

      const initialBirds =
        row.birdSex === 'female' ? row.initialFemales : row.initialMales;
      const openingLiveBirds = Math.max(0, initialBirds - priorDepletion);
      const dayKey = `${row.batchId}:${row.feedDate}:${row.birdSex}`;
      const dailyTotalKg = (dailyKgCentsByKey.get(dayKey) ?? Math.round(feedGivenKg * 100)) / 100;
      const gramsPerBird = computeGramsPerBird(dailyTotalKg, openingLiveBirds);

      return {
        id: row.id,
        houseId: row.houseId,
        houseName: row.houseName,
        batchId: row.batchId,
        batchCode: row.batchCode,
        feedDate: row.feedDate,
        birdSex: row.birdSex,
        feedType: row.feedType,
        quantityKg: row.quantityKg,
        quantity: row.quantityKg,
        unit: 'kg' as const,
        openingLiveBirds,
        gramsPerBird,
        notes: row.notes,
        version: row.version,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      };
    });

    res.status(200).json({
      records,
      totals: {
        kg: (totalKgCents / 100).toFixed(2),
        bags: '0.00',
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function createFeedConsumption(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = req.user!;
    const batchId = Number(req.body?.batchId);
    const feedDate = assertIsoDate(req.body?.feedDate, 'feedDate');
    assertManagerTodayOnly(actor.role, feedDate);
    assertNotFutureDate(feedDate, 'Feed date');
    const birdSex = parseBirdSex(req.body?.birdSex) ?? 'female';
    const feedType =
      sanitizeOptionalText(req.body?.feedType, 'feedType', 80) ?? 'Breeder Feed';
    const quantityKg = normalizeQuantityKg(req.body?.quantityKg ?? req.body?.quantity);
    const notes = sanitizeOptionalText(req.body?.notes, 'notes', 1000);

    if (!Number.isInteger(batchId) || batchId <= 0) {
      throw new HttpError(400, 'Valid flock batch is required.');
    }
    if (req.body?.houseId !== undefined && req.body?.houseId !== null && req.body?.houseId !== '') {
      assertManagerHouseAccess(actor, Number(req.body.houseId));
    }

    const created = await db.transaction(async (tx) => {
      const [batch] = await tx
        .select({
          id: flockBatches.id,
          houseId: flockBatches.houseId,
          batchCode: flockBatches.batchCode,
          status: flockBatches.status,
          placementDate: flockBatches.placementDate,
          houseName: houses.houseName,
          initialFemales: flockBatches.initialFemales,
          initialMales: flockBatches.initialMales,
        })
        .from(flockBatches)
        .innerJoin(houses, eq(flockBatches.houseId, houses.id))
        .where(eq(flockBatches.id, batchId))
        .limit(1);

      if (!batch) {
        throw new HttpError(404, 'Selected flock batch not found.');
      }
      assertManagerHouseAccess(actor, batch.houseId);
      assertActiveBatch(batch);
      assertOnOrAfterHousingDate(feedDate, batch.placementDate, 'Feed date');

      const [prior] = await tx
        .select({
          femaleDepletion: sql<number>`COALESCE(SUM(${mortalityRecords.femalesCount} + ${mortalityRecords.femaleCulls}), 0)::int`,
          maleDepletion: sql<number>`COALESCE(SUM(${mortalityRecords.malesCount} + ${mortalityRecords.maleCulls}), 0)::int`,
        })
        .from(mortalityRecords)
        .where(
          and(
            eq(mortalityRecords.batchId, batch.id),
            lt(mortalityRecords.mortalityDate, feedDate),
          ),
        );

      const openingLiveBirds =
        birdSex === 'female'
          ? Math.max(0, batch.initialFemales - Number(prior?.femaleDepletion ?? 0))
          : Math.max(0, batch.initialMales - Number(prior?.maleDepletion ?? 0));
      const gramsPerBird = computeGramsPerBird(Number(quantityKg), openingLiveBirds);

      const [row] = await tx
        .insert(feedConsumptionRecords)
        .values({
          houseId: batch.houseId,
          batchId: batch.id,
          feedDate,
          birdSex,
          feedType,
          quantity: quantityKg,
          quantityKg,
          unit: 'kg',
          notes,
          createdBy: actor.id,
          updatedBy: actor.id,
          version: 1,
        })
        .returning();

      const sexLabel = birdSex === 'female' ? 'Female' : 'Male';
      await writeAuditLog(tx, {
        actor,
        action: 'CREATE',
        entityType: 'feed_consumption',
        entityId: row.id,
        summaryText: `${actor.fullName} logged Feed Used (${feedDate}) for ${batch.houseName} · ${batch.batchCode} (${sexLabel}): ${quantityKg} kg (${gramsPerBird} g/bird)`,
        previousValues: null,
        updatedValues: {
          house: batch.houseName,
          batch: batch.batchCode,
          birdSex: sexLabel,
          date: feedDate,
          feedType,
          quantityKg,
          openingLiveBirds,
          gramsPerBird,
        },
      });

      return {
        ...row,
        openingLiveBirds,
        gramsPerBird,
      };
    });

    res.status(201).json({ record: created });
  } catch (err) {
    next(err);
  }
}

export async function updateFeedConsumption(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = req.user!;
    const id = Number(req.params.id);
    const version = Number(req.body?.version);
    const birdSex = parseBirdSex(req.body?.birdSex);
    const feedType =
      sanitizeOptionalText(req.body?.feedType, 'feedType', 80) ?? 'Breeder Feed';
    const quantityKg = normalizeQuantityKg(req.body?.quantityKg ?? req.body?.quantity);
    const notes = sanitizeOptionalText(req.body?.notes, 'notes', 1000);
    const reason = sanitizeOptionalText(req.body?.reason, 'reason', 500) ?? '';

    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid feed record ID.');
    }
    if (!Number.isInteger(version) || version < 1) {
      throw new HttpError(400, 'Valid record version is required.');
    }
    if (!reason) {
      throw new HttpError(400, 'Correction reason is required when editing feed consumption.');
    }

    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(feedConsumptionRecords)
        .where(eq(feedConsumptionRecords.id, id))
        .limit(1);

      if (!existing) {
        throw new HttpError(404, 'Feed consumption record not found.');
      }

      const [batch] = await tx
        .select({
          batchCode: flockBatches.batchCode,
          houseName: houses.houseName,
          initialFemales: flockBatches.initialFemales,
          initialMales: flockBatches.initialMales,
        })
        .from(flockBatches)
        .innerJoin(houses, eq(flockBatches.houseId, houses.id))
        .where(eq(flockBatches.id, existing.batchId))
        .limit(1);

      const nextBirdSex = birdSex ?? existing.birdSex;

      const [prior] = await tx
        .select({
          femaleDepletion: sql<number>`COALESCE(SUM(${mortalityRecords.femalesCount} + ${mortalityRecords.femaleCulls}), 0)::int`,
          maleDepletion: sql<number>`COALESCE(SUM(${mortalityRecords.malesCount} + ${mortalityRecords.maleCulls}), 0)::int`,
        })
        .from(mortalityRecords)
        .where(
          and(
            eq(mortalityRecords.batchId, existing.batchId),
            lt(mortalityRecords.mortalityDate, existing.feedDate),
          ),
        );

      const openingLiveBirds = batch
        ? nextBirdSex === 'female'
          ? Math.max(0, batch.initialFemales - Number(prior?.femaleDepletion ?? 0))
          : Math.max(0, batch.initialMales - Number(prior?.maleDepletion ?? 0))
        : 0;
      const gramsPerBird = computeGramsPerBird(Number(quantityKg), openingLiveBirds);

      const [row] = await tx
        .update(feedConsumptionRecords)
        .set({
          birdSex: nextBirdSex,
          feedType,
          quantity: quantityKg,
          quantityKg,
          unit: 'kg',
          notes,
          updatedBy: actor.id,
          version: existing.version + 1,
          updatedAt: new Date(),
        })
        .where(
          and(eq(feedConsumptionRecords.id, id), eq(feedConsumptionRecords.version, version)),
        )
        .returning();

      if (!row) {
        throw new HttpError(409, 'Feed record was modified concurrently. Please refresh.');
      }

      await writeAuditLog(tx, {
        actor,
        action: 'UPDATE',
        entityType: 'feed_consumption',
        entityId: row.id,
        summaryText: `${actor.fullName} updated Feed Log (${existing.feedDate}) for ${batch?.houseName ?? 'House'} · ${batch?.batchCode ?? 'Batch'}`,
        previousValues: {
          birdSex: existing.birdSex === 'female' ? 'Female' : 'Male',
          feedType: existing.feedType,
          quantityKg: existing.quantityKg,
        },
        updatedValues: {
          birdSex: row.birdSex === 'female' ? 'Female' : 'Male',
          feedType: row.feedType,
          quantityKg: row.quantityKg,
          openingLiveBirds,
          gramsPerBird,
        },
        reason,
      });

      return {
        ...row,
        openingLiveBirds,
        gramsPerBird,
      };
    });

    res.status(200).json({ record: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteFeedConsumption(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = req.user!;
    const id = Number(req.params.id);
    const version = Number(req.body?.version);
    const reason = sanitizeOptionalText(req.body?.reason, 'reason', 500) ?? '';

    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid feed record ID.');
    }
    if (!Number.isInteger(version) || version < 1) {
      throw new HttpError(400, 'Valid record version is required.');
    }
    if (!reason) {
      throw new HttpError(400, 'Reason is required when deleting a feed consumption record.');
    }

    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(feedConsumptionRecords)
        .where(eq(feedConsumptionRecords.id, id))
        .limit(1);

      if (!existing) {
        throw new HttpError(404, 'Feed consumption record not found.');
      }

      const [batch] = await tx
        .select({ batchCode: flockBatches.batchCode, houseName: houses.houseName })
        .from(flockBatches)
        .innerJoin(houses, eq(flockBatches.houseId, houses.id))
        .where(eq(flockBatches.id, existing.batchId))
        .limit(1);

      const [deleted] = await tx
        .delete(feedConsumptionRecords)
        .where(
          and(eq(feedConsumptionRecords.id, id), eq(feedConsumptionRecords.version, version)),
        )
        .returning();

      if (!deleted) {
        throw new HttpError(409, 'Feed record was modified concurrently. Please refresh.');
      }

      await writeAuditLog(tx, {
        actor,
        action: 'DELETE',
        entityType: 'feed_consumption',
        entityId: existing.id,
        summaryText: `${actor.fullName} deleted Feed Log (${existing.feedDate}) for ${batch?.houseName ?? 'House'} · ${batch?.batchCode ?? 'Batch'}: ${existing.quantityKg} kg (${existing.birdSex})`,
        previousValues: {
          feedDate: existing.feedDate,
          birdSex: existing.birdSex,
          feedType: existing.feedType,
          quantityKg: existing.quantityKg,
          notes: existing.notes,
        },
        updatedValues: null,
        reason,
      });
    });

    res.status(200).json({ deletedId: id });
  } catch (err) {
    next(err);
  }
}
