import { and, desc, eq, gte, isNull, lte, or } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.js';
import {
  eggSales,
  flockBatches,
  houses,
  users,
} from '../db/schema/index.js';
import { HttpError } from '../middleware/errorHandler.js';
import { writeAuditLog } from '../services/audit.service.js';
import { getHeStockSummary } from '../services/inventory.service.js';
import {
  assertIsoDate,
  assertManagerHouseAccess,
  assertNotFutureDate,
  assertOnOrAfterHousingDate,
  assertSafeInt,
  parseOptionalIsoDate,
  resolveScopedHouseId,
  sanitizeOptionalText,
} from '../utils/validation.js';

function parseOptionalPositiveInt(raw: unknown, fieldName: string): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new HttpError(400, `${fieldName} must be a positive integer or null.`);
  }
  return parsed;
}

function parsePositiveInt(raw: unknown, fieldName: string): number {
  return assertSafeInt(raw, fieldName, { min: 1, max: 10_000_000 });
}

export async function listEggSales(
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
      conditions.push(eq(eggSales.houseId, houseId));
    }
    if (batchId && Number.isInteger(batchId) && batchId > 0) {
      conditions.push(eq(eggSales.batchId, batchId));
    } else {
      // All Batches view strictly excludes closed-batch dispatches
      conditions.push(or(isNull(eggSales.batchId), eq(flockBatches.status, 'active'))!);
    }
    if (startDate) {
      conditions.push(gte(eggSales.saleDate, startDate));
    }
    if (endDate) {
      conditions.push(lte(eggSales.saleDate, endDate));
    }

    const rows = await db
      .select({
        id: eggSales.id,
        saleDate: eggSales.saleDate,
        houseId: eggSales.houseId,
        houseName: houses.houseName,
        batchId: eggSales.batchId,
        batchCode: flockBatches.batchCode,
        quantity: eggSales.quantity,
        vehicleNumber: eggSales.vehicleNumber,
        buyerParty: eggSales.buyerParty,
        notes: eggSales.notes,
        version: eggSales.version,
        createdBy: eggSales.createdBy,
        createdByName: users.fullName,
        createdAt: eggSales.createdAt,
        updatedAt: eggSales.updatedAt,
      })
      .from(eggSales)
      .leftJoin(houses, eq(eggSales.houseId, houses.id))
      .leftJoin(flockBatches, eq(eggSales.batchId, flockBatches.id))
      .innerJoin(users, eq(eggSales.createdBy, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(eggSales.saleDate), desc(eggSales.id));

    const totalDispatched = rows.reduce((acc, r) => acc + r.quantity, 0);

    res.status(200).json({
      records: rows,
      totalDispatched,
    });
  } catch (err) {
    next(err);
  }
}

export async function getEggSalesSummary(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = req.user!;
    const rawHouseId = req.query.houseId ? Number(req.query.houseId) : null;
    const houseId = resolveScopedHouseId(actor, rawHouseId);
    const rawBatchId = req.query.batchId ? Number(req.query.batchId) : null;
    const batchId = actor.role === 'manager' ? null : rawBatchId;
    const startDate = parseOptionalIsoDate(req.query.startDate, 'startDate');
    const endDate = parseOptionalIsoDate(req.query.endDate, 'endDate');
    const summary = await getHeStockSummary({ houseId, batchId, startDate, endDate });
    res.status(200).json(summary);
  } catch (err) {
    next(err);
  }
}

export async function createEggSale(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = req.user!;
    const saleDate = assertIsoDate(req.body?.saleDate, 'saleDate');
    assertNotFutureDate(saleDate, 'Dispatch date');
    const requestedHouseId = parseOptionalPositiveInt(req.body?.houseId, 'houseId');
    const requestedBatchId = parseOptionalPositiveInt(req.body?.batchId, 'batchId');
    const quantity = parsePositiveInt(req.body?.quantity, 'quantity');
    const vehicleNumber = sanitizeOptionalText(req.body?.vehicleNumber, 'vehicleNumber', 80);
    const buyerParty = sanitizeOptionalText(req.body?.buyerParty, 'buyerParty', 160);
    const notes = sanitizeOptionalText(req.body?.notes, 'notes', 1000);

    const created = await db.transaction(async (tx) => {
      let houseId = requestedHouseId;
      let houseName: string | null = null;
      let batchId = requestedBatchId;
      let batchCode: string | null = null;

      if (batchId !== null) {
        const [batch] = await tx
          .select({
            id: flockBatches.id,
            houseId: flockBatches.houseId,
            batchCode: flockBatches.batchCode,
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
        if (houseId !== null && houseId !== batch.houseId) {
          throw new HttpError(400, 'Selected batch does not belong to the selected house.');
        }
        // Closed batches are intentionally allowed here for post-close cold-room dispatches
        assertOnOrAfterHousingDate(saleDate, batch.placementDate, 'Dispatch date');
        houseId = batch.houseId;
        houseName = batch.houseName;
        batchCode = batch.batchCode;
      } else if (houseId !== null) {
        const [house] = await tx
          .select({ id: houses.id, houseName: houses.houseName })
          .from(houses)
          .where(eq(houses.id, houseId))
          .limit(1);

        if (!house) {
          throw new HttpError(404, 'Selected house not found.');
        }
        houseName = house.houseName;
      }

      assertManagerHouseAccess(actor, houseId);

      const [row] = await tx
        .insert(eggSales)
        .values({
          saleDate,
          houseId,
          batchId,
          quantity,
          vehicleNumber,
          buyerParty,
          notes,
          version: 1,
          createdBy: actor.id,
        })
        .returning();

      const targetLabel = houseName
        ? batchCode
          ? `${houseName} · ${batchCode}`
          : houseName
        : 'All Houses';

      await writeAuditLog(tx, {
        actor,
        action: 'CREATE',
        entityType: 'egg_sale',
        entityId: row.id,
        summaryText: `${actor.fullName} dispatched ${quantity} Hatching Eggs (${saleDate}) from ${targetLabel}${buyerParty ? ` to ${buyerParty}` : ''}`,
        previousValues: null,
        updatedValues: {
          saleDate,
          houseId,
          batchId,
          quantity,
          vehicleNumber,
          buyerParty,
          notes,
        },
      });

      return row;
    });

    res.status(201).json({ record: created });
  } catch (err) {
    next(err);
  }
}

export async function updateEggSale(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = req.user!;
    const id = Number(req.params.id);
    const version = Number(req.body?.version);
    const saleDate =
      req.body?.saleDate !== undefined ? assertIsoDate(req.body.saleDate, 'saleDate') : undefined;
    if (saleDate !== undefined) {
      assertNotFutureDate(saleDate, 'Dispatch date');
    }
    const quantity =
      req.body?.quantity !== undefined ? parsePositiveInt(req.body.quantity, 'quantity') : undefined;
    const requestedHouseId =
      req.body?.houseId !== undefined
        ? parseOptionalPositiveInt(req.body.houseId, 'houseId')
        : undefined;
    const requestedBatchId =
      req.body?.batchId !== undefined
        ? parseOptionalPositiveInt(req.body.batchId, 'batchId')
        : undefined;
    const vehicleNumber =
      req.body?.vehicleNumber !== undefined
        ? sanitizeOptionalText(req.body.vehicleNumber, 'vehicleNumber', 80)
        : undefined;
    const buyerParty =
      req.body?.buyerParty !== undefined
        ? sanitizeOptionalText(req.body.buyerParty, 'buyerParty', 160)
        : undefined;
    const notes =
      req.body?.notes !== undefined
        ? sanitizeOptionalText(req.body.notes, 'notes', 1000)
        : undefined;
    const reason = sanitizeOptionalText(req.body?.reason, 'reason', 500);

    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid egg sale record ID.');
    }
    if (!Number.isInteger(version) || version < 1) {
      throw new HttpError(400, 'Valid record version is required.');
    }

    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(eggSales)
        .where(eq(eggSales.id, id))
        .limit(1);

      if (!existing) {
        throw new HttpError(404, 'Egg sale record not found.');
      }

      let nextHouseId = requestedHouseId !== undefined ? requestedHouseId : existing.houseId;
      const nextBatchId = requestedBatchId !== undefined ? requestedBatchId : existing.batchId;

      if (nextBatchId !== null) {
        const [batch] = await tx
          .select({ id: flockBatches.id, houseId: flockBatches.houseId })
          .from(flockBatches)
          .where(eq(flockBatches.id, nextBatchId))
          .limit(1);
        if (!batch) {
          throw new HttpError(404, 'Selected flock batch not found.');
        }
        if (nextHouseId !== null && nextHouseId !== batch.houseId) {
          throw new HttpError(400, 'Selected batch does not belong to the selected house.');
        }
        nextHouseId = batch.houseId;
      } else if (nextHouseId !== null) {
        const [house] = await tx
          .select({ id: houses.id })
          .from(houses)
          .where(eq(houses.id, nextHouseId))
          .limit(1);
        if (!house) {
          throw new HttpError(404, 'Selected house not found.');
        }
      }

      const [row] = await tx
        .update(eggSales)
        .set({
          ...(saleDate !== undefined ? { saleDate } : {}),
          houseId: nextHouseId,
          batchId: nextBatchId,
          ...(quantity !== undefined ? { quantity } : {}),
          ...(vehicleNumber !== undefined ? { vehicleNumber } : {}),
          ...(buyerParty !== undefined ? { buyerParty } : {}),
          ...(notes !== undefined ? { notes } : {}),
          version: existing.version + 1,
          updatedAt: new Date(),
        })
        .where(and(eq(eggSales.id, id), eq(eggSales.version, version)))
        .returning();

      if (!row) {
        throw new HttpError(409, 'Egg sale record was modified concurrently. Please refresh.');
      }

      await writeAuditLog(tx, {
        actor,
        action: 'UPDATE',
        entityType: 'egg_sale',
        entityId: row.id,
        summaryText: `${actor.fullName} updated Hatching Egg Dispatch #${row.id} (${row.saleDate}): ${row.quantity} HE`,
        previousValues: {
          saleDate: existing.saleDate,
          houseId: existing.houseId,
          batchId: existing.batchId,
          quantity: existing.quantity,
          vehicleNumber: existing.vehicleNumber,
          buyerParty: existing.buyerParty,
          notes: existing.notes,
        },
        updatedValues: {
          saleDate: row.saleDate,
          houseId: row.houseId,
          batchId: row.batchId,
          quantity: row.quantity,
          vehicleNumber: row.vehicleNumber,
          buyerParty: row.buyerParty,
          notes: row.notes,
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

export async function deleteEggSale(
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
      throw new HttpError(400, 'Invalid egg sale record ID.');
    }
    if (!Number.isInteger(version) || version < 1) {
      throw new HttpError(400, 'Valid record version is required.');
    }
    if (!reason) {
      throw new HttpError(400, 'Reason is required when deleting an HE dispatch record.');
    }

    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(eggSales)
        .where(eq(eggSales.id, id))
        .limit(1);

      if (!existing) {
        throw new HttpError(404, 'Egg sale record not found.');
      }

      const [deleted] = await tx
        .delete(eggSales)
        .where(and(eq(eggSales.id, id), eq(eggSales.version, version)))
        .returning();

      if (!deleted) {
        throw new HttpError(409, 'Egg sale record was modified concurrently. Please refresh.');
      }

      await writeAuditLog(tx, {
        actor,
        action: 'DELETE',
        entityType: 'egg_sale',
        entityId: existing.id,
        summaryText: `${actor.fullName} deleted Hatching Egg Dispatch #${existing.id} (${existing.saleDate}): ${existing.quantity} HE`,
        previousValues: {
          saleDate: existing.saleDate,
          houseId: existing.houseId,
          batchId: existing.batchId,
          quantity: existing.quantity,
          vehicleNumber: existing.vehicleNumber,
          buyerParty: existing.buyerParty,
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
