import { and, desc, eq, gte, lte, ne, sql } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.js';
import { flockBatches, houses, mortalityRecords } from '../db/schema/index.js';
import { HttpError } from '../middleware/errorHandler.js';
import { writeAuditLog } from '../services/audit.service.js';

export async function listMortality(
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

    const conditions = [];
    if (houseId && Number.isInteger(houseId) && houseId > 0) {
      conditions.push(eq(mortalityRecords.houseId, houseId));
    }
    if (batchId && Number.isInteger(batchId) && batchId > 0) {
      conditions.push(eq(mortalityRecords.batchId, batchId));
    }
    if (startDate) {
      conditions.push(gte(mortalityRecords.mortalityDate, startDate));
    }
    if (endDate) {
      conditions.push(lte(mortalityRecords.mortalityDate, endDate));
    }

    const rows = await db
      .select({
        id: mortalityRecords.id,
        houseId: mortalityRecords.houseId,
        houseName: houses.houseName,
        batchId: mortalityRecords.batchId,
        batchCode: flockBatches.batchCode,
        mortalityDate: mortalityRecords.mortalityDate,
        femalesCount: mortalityRecords.femalesCount,
        malesCount: mortalityRecords.malesCount,
        reasonCategory: mortalityRecords.reasonCategory,
        notes: mortalityRecords.notes,
        version: mortalityRecords.version,
        createdAt: mortalityRecords.createdAt,
        updatedAt: mortalityRecords.updatedAt,
      })
      .from(mortalityRecords)
      .innerJoin(houses, eq(mortalityRecords.houseId, houses.id))
      .innerJoin(flockBatches, eq(mortalityRecords.batchId, flockBatches.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(mortalityRecords.mortalityDate), desc(mortalityRecords.id));

    res.status(200).json({ records: rows });
  } catch (err) {
    next(err);
  }
}

export async function createMortality(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = req.user!;
    const batchId = Number(req.body?.batchId);
    const mortalityDate =
      typeof req.body?.mortalityDate === 'string' ? req.body.mortalityDate.trim() : '';
    const femalesCount = Number(req.body?.femalesCount);
    const malesCount = Number(req.body?.malesCount);
    const reasonCategory =
      typeof req.body?.reasonCategory === 'string' ? req.body.reasonCategory.trim() : '';
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() || null : null;

    if (!Number.isInteger(batchId) || batchId <= 0) {
      throw new HttpError(400, 'Valid flock batch is required.');
    }
    if (!mortalityDate || !reasonCategory) {
      throw new HttpError(400, 'Mortality date and reason category are required.');
    }
    if (
      !Number.isInteger(femalesCount) ||
      femalesCount < 0 ||
      !Number.isInteger(malesCount) ||
      malesCount < 0
    ) {
      throw new HttpError(400, 'Female and Male mortality counts must be integers >= 0.');
    }
    if (femalesCount === 0 && malesCount === 0) {
      throw new HttpError(400, 'Enter at least 1 Female or Male mortality count.');
    }

    const created = await db.transaction(async (tx) => {
      const [batch] = await tx
        .select({
          id: flockBatches.id,
          houseId: flockBatches.houseId,
          batchCode: flockBatches.batchCode,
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

      const [totals] = await tx
        .select({
          totalFemales: sql<number>`COALESCE(SUM(${mortalityRecords.femalesCount}), 0)::int`,
          totalMales: sql<number>`COALESCE(SUM(${mortalityRecords.malesCount}), 0)::int`,
        })
        .from(mortalityRecords)
        .where(eq(mortalityRecords.batchId, batchId));

      const existingFemales = Number(totals?.totalFemales ?? 0);
      const existingMales = Number(totals?.totalMales ?? 0);

      if (existingFemales + femalesCount > batch.initialFemales) {
        throw new HttpError(
          400,
          `Cumulative Female mortality (${existingFemales + femalesCount}) cannot exceed initial Female count (${batch.initialFemales}).`,
        );
      }
      if (existingMales + malesCount > batch.initialMales) {
        throw new HttpError(
          400,
          `Cumulative Male mortality (${existingMales + malesCount}) cannot exceed initial Male count (${batch.initialMales}).`,
        );
      }

      const [row] = await tx
        .insert(mortalityRecords)
        .values({
          houseId: batch.houseId,
          batchId: batch.id,
          mortalityDate,
          femalesCount,
          malesCount,
          reasonCategory,
          notes,
          createdBy: actor.id,
          updatedBy: actor.id,
          version: 1,
        })
        .returning();

      await writeAuditLog(tx, {
        actor,
        action: 'CREATE',
        entityType: 'mortality',
        entityId: row.id,
        summaryText: `${actor.fullName} logged Mortality (${mortalityDate}) for ${batch.houseName} · ${batch.batchCode}: ${femalesCount} Female, ${malesCount} Male (${reasonCategory})`,
        previousValues: null,
        updatedValues: {
          house: batch.houseName,
          batch: batch.batchCode,
          date: mortalityDate,
          femalesCount,
          malesCount,
          reasonCategory,
        },
      });

      return row;
    });

    res.status(201).json({ record: created });
  } catch (err) {
    next(err);
  }
}

export async function updateMortality(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = req.user!;
    const id = Number(req.params.id);
    const version = Number(req.body?.version);
    const femalesCount = Number(req.body?.femalesCount);
    const malesCount = Number(req.body?.malesCount);
    const reasonCategory =
      typeof req.body?.reasonCategory === 'string' ? req.body.reasonCategory.trim() : '';
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() || null : null;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid mortality record ID.');
    }
    if (!Number.isInteger(version) || version < 1) {
      throw new HttpError(400, 'Valid record version is required.');
    }
    if (!reasonCategory || !reason) {
      throw new HttpError(400, 'Reason category and correction reason are required.');
    }
    if (
      !Number.isInteger(femalesCount) ||
      femalesCount < 0 ||
      !Number.isInteger(malesCount) ||
      malesCount < 0
    ) {
      throw new HttpError(400, 'Female and Male mortality counts must be integers >= 0.');
    }

    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(mortalityRecords)
        .where(eq(mortalityRecords.id, id))
        .limit(1);

      if (!existing) {
        throw new HttpError(404, 'Mortality record not found.');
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

      if (!batch) {
        throw new HttpError(404, 'Associated flock batch not found.');
      }

      const [otherTotals] = await tx
        .select({
          totalFemales: sql<number>`COALESCE(SUM(${mortalityRecords.femalesCount}), 0)::int`,
          totalMales: sql<number>`COALESCE(SUM(${mortalityRecords.malesCount}), 0)::int`,
        })
        .from(mortalityRecords)
        .where(
          and(
            eq(mortalityRecords.batchId, existing.batchId),
            ne(mortalityRecords.id, id),
          ),
        );

      const otherFemales = Number(otherTotals?.totalFemales ?? 0);
      const otherMales = Number(otherTotals?.totalMales ?? 0);

      if (otherFemales + femalesCount > batch.initialFemales) {
        throw new HttpError(
          400,
          `Cumulative Female mortality (${otherFemales + femalesCount}) cannot exceed initial Female count (${batch.initialFemales}).`,
        );
      }
      if (otherMales + malesCount > batch.initialMales) {
        throw new HttpError(
          400,
          `Cumulative Male mortality (${otherMales + malesCount}) cannot exceed initial Male count (${batch.initialMales}).`,
        );
      }

      const [row] = await tx
        .update(mortalityRecords)
        .set({
          femalesCount,
          malesCount,
          reasonCategory,
          notes,
          updatedBy: actor.id,
          version: existing.version + 1,
          updatedAt: new Date(),
        })
        .where(and(eq(mortalityRecords.id, id), eq(mortalityRecords.version, version)))
        .returning();

      if (!row) {
        throw new HttpError(409, 'Mortality record was modified concurrently. Please refresh.');
      }

      await writeAuditLog(tx, {
        actor,
        action: 'UPDATE',
        entityType: 'mortality',
        entityId: row.id,
        summaryText: `${actor.fullName} updated Mortality Log (${existing.mortalityDate}) for ${batch.houseName} · ${batch.batchCode}`,
        previousValues: {
          femalesCount: existing.femalesCount,
          malesCount: existing.malesCount,
          reasonCategory: existing.reasonCategory,
        },
        updatedValues: {
          femalesCount: row.femalesCount,
          malesCount: row.malesCount,
          reasonCategory: row.reasonCategory,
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
