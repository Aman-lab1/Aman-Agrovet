import { and, desc, eq, gte, lte, ne, sql } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.js';
import { flockBatches, houses, mortalityRecords } from '../db/schema/index.js';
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

function parseNonNegativeInt(raw: unknown, fieldName: string, defaultValue = 0): number {
  return assertSafeInt(raw, fieldName, { min: 0, max: 1_000_000, defaultValue });
}

function formatMortalityRow<
  T extends {
    femalesCount: number;
    malesCount: number;
    femaleCulls: number;
    maleCulls: number;
  },
>(row: T) {
  return {
    ...row,
    femaleMortality: row.femalesCount,
    maleMortality: row.malesCount,
    totalFemaleDepletion: row.femalesCount + row.femaleCulls,
    totalMaleDepletion: row.malesCount + row.maleCulls,
  };
}

export async function listMortality(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const houseId = req.query.houseId ? Number(req.query.houseId) : null;
    const batchId = req.query.batchId ? Number(req.query.batchId) : null;
    const startDate = parseOptionalIsoDate(req.query.startDate, 'startDate');
    const endDate = parseOptionalIsoDate(req.query.endDate, 'endDate');

    const conditions = [];
    if (houseId && Number.isInteger(houseId) && houseId > 0) {
      conditions.push(eq(mortalityRecords.houseId, houseId));
    }
    if (batchId && Number.isInteger(batchId) && batchId > 0) {
      conditions.push(eq(mortalityRecords.batchId, batchId));
    } else {
      // All Batches view strictly scopes to active batches only
      conditions.push(eq(flockBatches.status, 'active'));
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
        femaleCulls: mortalityRecords.femaleCulls,
        maleCulls: mortalityRecords.maleCulls,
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

    res.status(200).json({ records: rows.map(formatMortalityRow) });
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
    const mortalityDate = assertIsoDate(req.body?.mortalityDate, 'mortalityDate');
    assertManagerTodayOnly(actor.role, mortalityDate);
    assertNotFutureDate(mortalityDate, 'Mortality date');
    const femaleMortality = parseNonNegativeInt(
      req.body?.femaleMortality ?? req.body?.femalesCount,
      'femaleMortality',
      0,
    );
    const maleMortality = parseNonNegativeInt(
      req.body?.maleMortality ?? req.body?.malesCount,
      'maleMortality',
      0,
    );
    const femaleCulls = parseNonNegativeInt(req.body?.femaleCulls, 'femaleCulls', 0);
    const maleCulls = parseNonNegativeInt(req.body?.maleCulls, 'maleCulls', 0);
    const reasonCategory =
      sanitizeOptionalText(req.body?.reasonCategory, 'reasonCategory', 80) ?? 'General';
    const notes = sanitizeOptionalText(req.body?.notes, 'notes', 1000);

    if (!Number.isInteger(batchId) || batchId <= 0) {
      throw new HttpError(400, 'Valid flock batch is required.');
    }
    if (req.body?.houseId !== undefined && req.body?.houseId !== null && req.body?.houseId !== '') {
      assertManagerHouseAccess(actor, Number(req.body.houseId));
    }
    if (femaleMortality + femaleCulls + maleMortality + maleCulls === 0) {
      throw new HttpError(400, 'Enter at least 1 Female or Male mortality or cull count.');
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
      assertOnOrAfterHousingDate(mortalityDate, batch.placementDate, 'Mortality date');

      const [totals] = await tx
        .select({
          totalFemaleDepletion: sql<number>`COALESCE(SUM(${mortalityRecords.femalesCount} + ${mortalityRecords.femaleCulls}), 0)::int`,
          totalMaleDepletion: sql<number>`COALESCE(SUM(${mortalityRecords.malesCount} + ${mortalityRecords.maleCulls}), 0)::int`,
        })
        .from(mortalityRecords)
        .where(eq(mortalityRecords.batchId, batchId));

      const existingFemaleDepletion = Number(totals?.totalFemaleDepletion ?? 0);
      const existingMaleDepletion = Number(totals?.totalMaleDepletion ?? 0);
      const nextFemaleDepletion = existingFemaleDepletion + femaleMortality + femaleCulls;
      const nextMaleDepletion = existingMaleDepletion + maleMortality + maleCulls;

      if (nextFemaleDepletion > batch.initialFemales) {
        throw new HttpError(
          400,
          `Cumulative Female depletion (mortality + culls = ${nextFemaleDepletion}) cannot exceed initial Female count (${batch.initialFemales}).`,
        );
      }
      if (nextMaleDepletion > batch.initialMales) {
        throw new HttpError(
          400,
          `Cumulative Male depletion (mortality + culls = ${nextMaleDepletion}) cannot exceed initial Male count (${batch.initialMales}).`,
        );
      }

      const [row] = await tx
        .insert(mortalityRecords)
        .values({
          houseId: batch.houseId,
          batchId: batch.id,
          mortalityDate,
          femalesCount: femaleMortality,
          malesCount: maleMortality,
          femaleCulls,
          maleCulls,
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
        summaryText: `${actor.fullName} logged Mortality & Culls (${mortalityDate}) for ${batch.houseName} · ${batch.batchCode}: F Mort ${femaleMortality}, F Cull ${femaleCulls}, M Mort ${maleMortality}, M Cull ${maleCulls} (${reasonCategory})`,
        previousValues: null,
        updatedValues: {
          house: batch.houseName,
          batch: batch.batchCode,
          date: mortalityDate,
          femaleMortality,
          femaleCulls,
          maleMortality,
          maleCulls,
          reasonCategory,
        },
      });

      return formatMortalityRow(row);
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
    const femaleMortality = parseNonNegativeInt(
      req.body?.femaleMortality ?? req.body?.femalesCount,
      'femaleMortality',
      0,
    );
    const maleMortality = parseNonNegativeInt(
      req.body?.maleMortality ?? req.body?.malesCount,
      'maleMortality',
      0,
    );
    const femaleCulls = parseNonNegativeInt(req.body?.femaleCulls, 'femaleCulls', 0);
    const maleCulls = parseNonNegativeInt(req.body?.maleCulls, 'maleCulls', 0);
    const reasonCategory =
      sanitizeOptionalText(req.body?.reasonCategory, 'reasonCategory', 80) ?? 'General';
    const notes = sanitizeOptionalText(req.body?.notes, 'notes', 1000);
    const reason = sanitizeOptionalText(req.body?.reason, 'reason', 500) ?? '';

    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid mortality record ID.');
    }
    if (!Number.isInteger(version) || version < 1) {
      throw new HttpError(400, 'Valid record version is required.');
    }
    if (!reason) {
      throw new HttpError(400, 'Correction reason is required.');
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
          totalFemaleDepletion: sql<number>`COALESCE(SUM(${mortalityRecords.femalesCount} + ${mortalityRecords.femaleCulls}), 0)::int`,
          totalMaleDepletion: sql<number>`COALESCE(SUM(${mortalityRecords.malesCount} + ${mortalityRecords.maleCulls}), 0)::int`,
        })
        .from(mortalityRecords)
        .where(
          and(
            eq(mortalityRecords.batchId, existing.batchId),
            ne(mortalityRecords.id, id),
          ),
        );

      const otherFemaleDepletion = Number(otherTotals?.totalFemaleDepletion ?? 0);
      const otherMaleDepletion = Number(otherTotals?.totalMaleDepletion ?? 0);
      const nextFemaleDepletion = otherFemaleDepletion + femaleMortality + femaleCulls;
      const nextMaleDepletion = otherMaleDepletion + maleMortality + maleCulls;

      if (nextFemaleDepletion > batch.initialFemales) {
        throw new HttpError(
          400,
          `Cumulative Female depletion (mortality + culls = ${nextFemaleDepletion}) cannot exceed initial Female count (${batch.initialFemales}).`,
        );
      }
      if (nextMaleDepletion > batch.initialMales) {
        throw new HttpError(
          400,
          `Cumulative Male depletion (mortality + culls = ${nextMaleDepletion}) cannot exceed initial Male count (${batch.initialMales}).`,
        );
      }

      const [row] = await tx
        .update(mortalityRecords)
        .set({
          femalesCount: femaleMortality,
          malesCount: maleMortality,
          femaleCulls,
          maleCulls,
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
        summaryText: `${actor.fullName} updated Mortality & Culls Log (${existing.mortalityDate}) for ${batch.houseName} · ${batch.batchCode}`,
        previousValues: {
          femaleMortality: existing.femalesCount,
          femaleCulls: existing.femaleCulls,
          maleMortality: existing.malesCount,
          maleCulls: existing.maleCulls,
          reasonCategory: existing.reasonCategory,
        },
        updatedValues: {
          femaleMortality: row.femalesCount,
          femaleCulls: row.femaleCulls,
          maleMortality: row.malesCount,
          maleCulls: row.maleCulls,
          reasonCategory: row.reasonCategory,
        },
        reason,
      });

      return formatMortalityRow(row);
    });

    res.status(200).json({ record: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteMortality(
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
      throw new HttpError(400, 'Invalid mortality record ID.');
    }
    if (!Number.isInteger(version) || version < 1) {
      throw new HttpError(400, 'Valid record version is required.');
    }
    if (!reason) {
      throw new HttpError(400, 'Reason is required when deleting a mortality record.');
    }

    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(mortalityRecords)
        .where(eq(mortalityRecords.id, id))
        .limit(1);

      if (!existing) {
        throw new HttpError(404, 'Mortality record not found.');
      }

      const [batch] = await tx
        .select({ batchCode: flockBatches.batchCode, houseName: houses.houseName })
        .from(flockBatches)
        .innerJoin(houses, eq(flockBatches.houseId, houses.id))
        .where(eq(flockBatches.id, existing.batchId))
        .limit(1);

      const [deleted] = await tx
        .delete(mortalityRecords)
        .where(and(eq(mortalityRecords.id, id), eq(mortalityRecords.version, version)))
        .returning();

      if (!deleted) {
        throw new HttpError(409, 'Mortality record was modified concurrently. Please refresh.');
      }

      await writeAuditLog(tx, {
        actor,
        action: 'DELETE',
        entityType: 'mortality',
        entityId: existing.id,
        summaryText: `${actor.fullName} deleted Mortality & Culls Log (${existing.mortalityDate}) for ${batch?.houseName ?? 'House'} · ${batch?.batchCode ?? 'Batch'}: F Mort ${existing.femalesCount}, F Cull ${existing.femaleCulls}, M Mort ${existing.malesCount}, M Cull ${existing.maleCulls}`,
        previousValues: {
          mortalityDate: existing.mortalityDate,
          femaleMortality: existing.femalesCount,
          femaleCulls: existing.femaleCulls,
          maleMortality: existing.malesCount,
          maleCulls: existing.maleCulls,
          reasonCategory: existing.reasonCategory,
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
