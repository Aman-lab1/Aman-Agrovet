import { and, desc, eq, gte, inArray, lt, lte, sql } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.js';
import {
  eggProductionRecords,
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
  assertSafeInt,
  parseOptionalIsoDate,
  sanitizeOptionalText,
} from '../utils/validation.js';

function parseNonNegativeInt(raw: unknown, fieldName: string, defaultValue?: number): number {
  return assertSafeInt(raw, fieldName, { min: 0, max: 10_000_000, defaultValue });
}

function parseEggInputs(body: Record<string, unknown> | undefined) {
  const hatchingEggs = parseNonNegativeInt(body?.hatchingEggs, 'hatchingEggs');
  const commercialEggs = parseNonNegativeInt(body?.commercialEggs, 'commercialEggs');
  const jumboEggs = parseNonNegativeInt(body?.jumboEggs, 'jumboEggs', 0);

  // Backwards-compatible fallback: if legacy client sends rejectEggs without crackEggs/kachaEggs
  const hasCrackOrKacha =
    body?.crackEggs !== undefined || body?.kachaEggs !== undefined;
  const crackEggs = hasCrackOrKacha
    ? parseNonNegativeInt(body?.crackEggs, 'crackEggs', 0)
    : parseNonNegativeInt(body?.rejectEggs, 'rejectEggs', 0);
  const kachaEggs = hasCrackOrKacha
    ? parseNonNegativeInt(body?.kachaEggs, 'kachaEggs', 0)
    : 0;

  const rejectTotal = crackEggs + kachaEggs;
  const commercialDisplay = commercialEggs + jumboEggs;
  const totalEggs = hatchingEggs + commercialEggs + jumboEggs + crackEggs + kachaEggs;

  return {
    hatchingEggs,
    commercialEggs,
    jumboEggs,
    crackEggs,
    kachaEggs,
    rejectEggs: rejectTotal,
    rejectTotal,
    commercialDisplay,
    totalEggs,
  };
}

function computeDerivedEggFields<
  T extends {
    hatchingEggs: number;
    commercialEggs: number;
    jumboEggs: number;
    crackEggs: number;
    kachaEggs: number;
    rejectEggs: number;
  },
>(row: T) {
  const rejectTotal = row.crackEggs + row.kachaEggs;
  const commercialDisplay = row.commercialEggs + row.jumboEggs;
  const totalEggs =
    row.hatchingEggs + row.commercialEggs + row.jumboEggs + row.crackEggs + row.kachaEggs;
  return {
    ...row,
    rejectEggs: rejectTotal,
    rejectTotal,
    commercialDisplay,
    totalEggs,
  };
}

export async function listEggProduction(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const houseId = req.query.houseId ? Number(req.query.houseId) : null;
    const batchId = req.query.batchId ? Number(req.query.batchId) : null;
    const startDate = parseOptionalIsoDate(req.query.startDate, 'startDate');
    const endDate = parseOptionalIsoDate(req.query.endDate, 'endDate');

    const conditions = [eq(eggProductionRecords.isDeleted, false)];
    if (houseId && Number.isInteger(houseId) && houseId > 0) {
      conditions.push(eq(eggProductionRecords.houseId, houseId));
    }
    if (batchId && Number.isInteger(batchId) && batchId > 0) {
      conditions.push(eq(eggProductionRecords.batchId, batchId));
    } else {
      // All Batches view strictly scopes to active batches only; closed batches
      // are only shown when explicitly requested by batchId.
      conditions.push(eq(flockBatches.status, 'active'));
    }
    if (startDate) {
      conditions.push(gte(eggProductionRecords.collectionDate, startDate));
    }
    if (endDate) {
      conditions.push(lte(eggProductionRecords.collectionDate, endDate));
    }

    const rows = await db
      .select({
        id: eggProductionRecords.id,
        houseId: eggProductionRecords.houseId,
        houseName: houses.houseName,
        batchId: eggProductionRecords.batchId,
        batchCode: flockBatches.batchCode,
        initialFemales: flockBatches.initialFemales,
        collectionDate: eggProductionRecords.collectionDate,
        hatchingEggs: eggProductionRecords.hatchingEggs,
        commercialEggs: eggProductionRecords.commercialEggs,
        jumboEggs: eggProductionRecords.jumboEggs,
        crackEggs: eggProductionRecords.crackEggs,
        kachaEggs: eggProductionRecords.kachaEggs,
        rejectEggs: eggProductionRecords.rejectEggs,
        notes: eggProductionRecords.notes,
        version: eggProductionRecords.version,
        createdAt: eggProductionRecords.createdAt,
        updatedAt: eggProductionRecords.updatedAt,
      })
      .from(eggProductionRecords)
      .innerJoin(houses, eq(eggProductionRecords.houseId, houses.id))
      .innerJoin(flockBatches, eq(eggProductionRecords.batchId, flockBatches.id))
      .where(and(...conditions))
      .orderBy(desc(eggProductionRecords.collectionDate), desc(eggProductionRecords.id));

    // Compute openingLiveFemales strictly before collectionDate using a batch-scoped,
    // date-bounded query and pre-indexed prefix sums (O((N + M) log M) instead of O(N * M)).
    const batchIds = Array.from(new Set(rows.map((r) => r.batchId)));
    const maxCollectionDate = rows.reduce<string>(
      (maxDate, r) => (r.collectionDate > maxDate ? r.collectionDate : maxDate),
      '',
    );

    const depletionPrefixByBatch = new Map<
      number,
      Array<{ date: string; cumFemaleDepletion: number }>
    >();

    if (batchIds.length > 0 && maxCollectionDate) {
      const scopedMortality = await db
        .select({
          batchId: mortalityRecords.batchId,
          mortalityDate: mortalityRecords.mortalityDate,
          femalesCount: mortalityRecords.femalesCount,
          femaleCulls: mortalityRecords.femaleCulls,
        })
        .from(mortalityRecords)
        .where(
          and(
            inArray(mortalityRecords.batchId, batchIds),
            lt(mortalityRecords.mortalityDate, maxCollectionDate),
          ),
        );

      const byBatchDate = new Map<number, Map<string, number>>();
      for (const m of scopedMortality) {
        let dateMap = byBatchDate.get(m.batchId);
        if (!dateMap) {
          dateMap = new Map<string, number>();
          byBatchDate.set(m.batchId, dateMap);
        }
        dateMap.set(
          m.mortalityDate,
          (dateMap.get(m.mortalityDate) ?? 0) + m.femalesCount + m.femaleCulls,
        );
      }

      for (const [bId, dateMap] of byBatchDate.entries()) {
        const sortedDates = Array.from(dateMap.keys()).sort();
        let running = 0;
        const prefix = sortedDates.map((d) => {
          running += dateMap.get(d) ?? 0;
          return { date: d, cumFemaleDepletion: running };
        });
        depletionPrefixByBatch.set(bId, prefix);
      }
    }

    const getFemaleDepletionBefore = (bId: number, targetDate: string): number => {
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
      return ans >= 0 ? prefix[ans].cumFemaleDepletion : 0;
    };

    const records = rows.map((row) => {
      const depletionBeforeDate = getFemaleDepletionBefore(row.batchId, row.collectionDate);
      const openingLiveFemales = Math.max(0, row.initialFemales - depletionBeforeDate);
      return {
        ...computeDerivedEggFields(row),
        openingLiveFemales,
      };
    });

    res.status(200).json({ records });
  } catch (err) {
    next(err);
  }
}

export async function createEggProduction(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = req.user!;
    const batchId = Number(req.body?.batchId);
    const collectionDate = assertIsoDate(req.body?.collectionDate, 'collectionDate');
    assertManagerTodayOnly(actor.role, collectionDate);
    assertNotFutureDate(collectionDate, 'Collection date');
    const notes = sanitizeOptionalText(req.body?.notes, 'notes', 1000);

    if (!Number.isInteger(batchId) || batchId <= 0) {
      throw new HttpError(400, 'Valid flock batch is required.');
    }
    if (req.body?.houseId !== undefined && req.body?.houseId !== null && req.body?.houseId !== '') {
      assertManagerHouseAccess(actor, Number(req.body.houseId));
    }

    const eggs = parseEggInputs(req.body);

    const created = await db.transaction(async (tx) => {
      const [batch] = await tx
        .select({
          id: flockBatches.id,
          houseId: flockBatches.houseId,
          batchCode: flockBatches.batchCode,
          status: flockBatches.status,
          placementDate: flockBatches.placementDate,
          houseName: houses.houseName,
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
      assertOnOrAfterHousingDate(collectionDate, batch.placementDate, 'Collection date');

      const [row] = await tx
        .insert(eggProductionRecords)
        .values({
          houseId: batch.houseId,
          batchId: batch.id,
          collectionDate,
          hatchingEggs: eggs.hatchingEggs,
          commercialEggs: eggs.commercialEggs,
          jumboEggs: eggs.jumboEggs,
          crackEggs: eggs.crackEggs,
          kachaEggs: eggs.kachaEggs,
          rejectEggs: eggs.rejectTotal,
          notes,
          isDeleted: false,
          createdBy: actor.id,
          updatedBy: actor.id,
          version: 1,
        })
        .returning();

      await writeAuditLog(tx, {
        actor,
        action: 'CREATE',
        entityType: 'egg_production',
        entityId: row.id,
        summaryText: `${actor.fullName} logged Egg Production (${collectionDate}) for ${batch.houseName} · ${batch.batchCode}: ${eggs.hatchingEggs} HE, ${eggs.commercialEggs} Comm, ${eggs.jumboEggs} Jumbo, ${eggs.crackEggs} Crack, ${eggs.kachaEggs} Kacha (Total ${eggs.totalEggs})`,
        previousValues: null,
        updatedValues: {
          house: batch.houseName,
          batch: batch.batchCode,
          date: collectionDate,
          hatchingEggs: eggs.hatchingEggs,
          commercialEggs: eggs.commercialEggs,
          jumboEggs: eggs.jumboEggs,
          crackEggs: eggs.crackEggs,
          kachaEggs: eggs.kachaEggs,
          commercialDisplay: eggs.commercialDisplay,
          rejectTotal: eggs.rejectTotal,
          totalEggs: eggs.totalEggs,
        },
      });

      return computeDerivedEggFields(row);
    });

    res.status(201).json({ record: created });
  } catch (err) {
    next(err);
  }
}

export async function updateEggProduction(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = req.user!;
    const id = Number(req.params.id);
    const version = Number(req.body?.version);
    const notes = sanitizeOptionalText(req.body?.notes, 'notes', 1000);
    const reason = sanitizeOptionalText(req.body?.reason, 'reason', 500) ?? '';

    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid egg production record ID.');
    }
    if (!Number.isInteger(version) || version < 1) {
      throw new HttpError(400, 'Valid record version is required.');
    }
    if (!reason) {
      throw new HttpError(400, 'Correction reason is required when editing egg production.');
    }

    const eggs = parseEggInputs(req.body);

    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(eggProductionRecords)
        .where(and(eq(eggProductionRecords.id, id), eq(eggProductionRecords.isDeleted, false)))
        .limit(1);

      if (!existing) {
        throw new HttpError(404, 'Egg production record not found.');
      }

      const [batch] = await tx
        .select({ batchCode: flockBatches.batchCode, houseName: houses.houseName })
        .from(flockBatches)
        .innerJoin(houses, eq(flockBatches.houseId, houses.id))
        .where(eq(flockBatches.id, existing.batchId))
        .limit(1);

      const [row] = await tx
        .update(eggProductionRecords)
        .set({
          hatchingEggs: eggs.hatchingEggs,
          commercialEggs: eggs.commercialEggs,
          jumboEggs: eggs.jumboEggs,
          crackEggs: eggs.crackEggs,
          kachaEggs: eggs.kachaEggs,
          rejectEggs: eggs.rejectTotal,
          notes,
          updatedBy: actor.id,
          version: existing.version + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(eggProductionRecords.id, id),
            eq(eggProductionRecords.version, version),
            eq(eggProductionRecords.isDeleted, false),
          ),
        )
        .returning();

      if (!row) {
        throw new HttpError(409, 'Egg record was modified concurrently. Please refresh.');
      }

      await writeAuditLog(tx, {
        actor,
        action: 'UPDATE',
        entityType: 'egg_production',
        entityId: row.id,
        summaryText: `${actor.fullName} updated Egg Log (${existing.collectionDate}) for ${batch?.houseName ?? 'House'} · ${batch?.batchCode ?? 'Batch'}`,
        previousValues: {
          hatchingEggs: existing.hatchingEggs,
          commercialEggs: existing.commercialEggs,
          jumboEggs: existing.jumboEggs,
          crackEggs: existing.crackEggs,
          kachaEggs: existing.kachaEggs,
        },
        updatedValues: {
          hatchingEggs: row.hatchingEggs,
          commercialEggs: row.commercialEggs,
          jumboEggs: row.jumboEggs,
          crackEggs: row.crackEggs,
          kachaEggs: row.kachaEggs,
          commercialDisplay: eggs.commercialDisplay,
          rejectTotal: eggs.rejectTotal,
          totalEggs: eggs.totalEggs,
        },
        reason,
      });

      return computeDerivedEggFields(row);
    });

    res.status(200).json({ record: updated });
  } catch (err) {
    next(err);
  }
}

export async function voidEggProduction(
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
      throw new HttpError(400, 'Invalid egg production record ID.');
    }
    if (!Number.isInteger(version) || version < 1) {
      throw new HttpError(400, 'Valid record version is required.');
    }
    if (!reason) {
      throw new HttpError(400, 'Reason is required when voiding an egg production record.');
    }

    const voided = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(eggProductionRecords)
        .where(and(eq(eggProductionRecords.id, id), eq(eggProductionRecords.isDeleted, false)))
        .limit(1);

      if (!existing) {
        throw new HttpError(404, 'Egg production record not found.');
      }

      const [batch] = await tx
        .select({ batchCode: flockBatches.batchCode, houseName: houses.houseName })
        .from(flockBatches)
        .innerJoin(houses, eq(flockBatches.houseId, houses.id))
        .where(eq(flockBatches.id, existing.batchId))
        .limit(1);

      const [row] = await tx
        .update(eggProductionRecords)
        .set({
          isDeleted: true,
          updatedBy: actor.id,
          version: existing.version + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(eggProductionRecords.id, id),
            eq(eggProductionRecords.version, version),
            sql`${eggProductionRecords.isDeleted} = false`,
          ),
        )
        .returning();

      if (!row) {
        throw new HttpError(409, 'Egg record was modified concurrently. Please refresh.');
      }

      await writeAuditLog(tx, {
        actor,
        action: 'VOID',
        entityType: 'egg_production',
        entityId: row.id,
        summaryText: `${actor.fullName} voided Egg Log (${existing.collectionDate}) for ${batch?.houseName ?? 'House'} · ${batch?.batchCode ?? 'Batch'}`,
        previousValues: {
          hatchingEggs: existing.hatchingEggs,
          commercialEggs: existing.commercialEggs,
          jumboEggs: existing.jumboEggs,
          crackEggs: existing.crackEggs,
          kachaEggs: existing.kachaEggs,
          status: 'Active',
        },
        updatedValues: {
          status: 'Voided',
        },
        reason,
      });

      return computeDerivedEggFields(row);
    });

    res.status(200).json({ record: voided });
  } catch (err) {
    next(err);
  }
}
