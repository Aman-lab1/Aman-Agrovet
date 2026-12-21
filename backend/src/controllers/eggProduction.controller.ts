import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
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

export async function listEggProduction(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const houseId = req.query.houseId ? Number(req.query.houseId) : null;
    const batchId = req.query.batchId ? Number(req.query.batchId) : null;
    const startDate =
      typeof req.query.startDate === 'string' && req.query.startDate.trim()
        ? req.query.startDate.trim()
        : null;
    const endDate =
      typeof req.query.endDate === 'string' && req.query.endDate.trim()
        ? req.query.endDate.trim()
        : null;

    const conditions = [eq(eggProductionRecords.isDeleted, false)];
    if (houseId && Number.isInteger(houseId) && houseId > 0) {
      conditions.push(eq(eggProductionRecords.houseId, houseId));
    }
    if (batchId && Number.isInteger(batchId) && batchId > 0) {
      conditions.push(eq(eggProductionRecords.batchId, batchId));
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

    // Compute openingLiveFemales strictly before collectionDate for accurate HDEP %
    const allMortality = await db
      .select({
        batchId: mortalityRecords.batchId,
        mortalityDate: mortalityRecords.mortalityDate,
        femalesCount: mortalityRecords.femalesCount,
      })
      .from(mortalityRecords);

    const records = rows.map((row) => {
      const deathsBeforeDate = allMortality
        .filter((m) => m.batchId === row.batchId && m.mortalityDate < row.collectionDate)
        .reduce((acc, m) => acc + m.femalesCount, 0);
      const openingLiveFemales = Math.max(0, row.initialFemales - deathsBeforeDate);
      return {
        ...row,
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
    const collectionDate =
      typeof req.body?.collectionDate === 'string' ? req.body.collectionDate.trim() : '';
    const hatchingEggs = Number(req.body?.hatchingEggs);
    const commercialEggs = Number(req.body?.commercialEggs);
    const rejectEggs = Number(req.body?.rejectEggs);
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() || null : null;

    if (!Number.isInteger(batchId) || batchId <= 0) {
      throw new HttpError(400, 'Valid flock batch is required.');
    }
    if (!collectionDate) {
      throw new HttpError(400, 'Collection date is required.');
    }
    if (
      !Number.isInteger(hatchingEggs) ||
      hatchingEggs < 0 ||
      !Number.isInteger(commercialEggs) ||
      commercialEggs < 0 ||
      !Number.isInteger(rejectEggs) ||
      rejectEggs < 0
    ) {
      throw new HttpError(400, 'Egg counts must be non-negative integers.');
    }

    const created = await db.transaction(async (tx) => {
      const [batch] = await tx
        .select({
          id: flockBatches.id,
          houseId: flockBatches.houseId,
          batchCode: flockBatches.batchCode,
          houseName: houses.houseName,
        })
        .from(flockBatches)
        .innerJoin(houses, eq(flockBatches.houseId, houses.id))
        .where(eq(flockBatches.id, batchId))
        .limit(1);

      if (!batch) {
        throw new HttpError(404, 'Selected flock batch not found.');
      }

      const [row] = await tx
        .insert(eggProductionRecords)
        .values({
          houseId: batch.houseId,
          batchId: batch.id,
          collectionDate,
          hatchingEggs,
          commercialEggs,
          rejectEggs,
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
        summaryText: `${actor.fullName} logged Egg Production (${collectionDate}) for ${batch.houseName} · ${batch.batchCode}: ${hatchingEggs} Hatching, ${commercialEggs} Commercial, ${rejectEggs} Reject`,
        previousValues: null,
        updatedValues: {
          house: batch.houseName,
          batch: batch.batchCode,
          date: collectionDate,
          hatchingEggs,
          commercialEggs,
          rejectEggs,
        },
      });

      return row;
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
    const hatchingEggs = Number(req.body?.hatchingEggs);
    const commercialEggs = Number(req.body?.commercialEggs);
    const rejectEggs = Number(req.body?.rejectEggs);
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() || null : null;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid egg production record ID.');
    }
    if (!Number.isInteger(version) || version < 1) {
      throw new HttpError(400, 'Valid record version is required.');
    }
    if (!reason) {
      throw new HttpError(400, 'Correction reason is required when editing egg production.');
    }
    if (
      !Number.isInteger(hatchingEggs) ||
      hatchingEggs < 0 ||
      !Number.isInteger(commercialEggs) ||
      commercialEggs < 0 ||
      !Number.isInteger(rejectEggs) ||
      rejectEggs < 0
    ) {
      throw new HttpError(400, 'Egg counts must be non-negative integers.');
    }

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
          hatchingEggs,
          commercialEggs,
          rejectEggs,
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
          rejectEggs: existing.rejectEggs,
        },
        updatedValues: {
          hatchingEggs: row.hatchingEggs,
          commercialEggs: row.commercialEggs,
          rejectEggs: row.rejectEggs,
        },
        reason,
      });

      return row;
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
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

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
          rejectEggs: existing.rejectEggs,
          status: 'Active',
        },
        updatedValues: {
          status: 'Voided',
        },
        reason,
      });

      return row;
    });

    res.status(200).json({ record: voided });
  } catch (err) {
    next(err);
  }
}
