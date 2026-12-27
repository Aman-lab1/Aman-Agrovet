import { and, desc, eq, gte, lte } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.js';
import {
  feedStockEntries,
  flockBatches,
  houses,
} from '../db/schema/index.js';
import { HttpError } from '../middleware/errorHandler.js';
import { writeAuditLog } from '../services/audit.service.js';
import {
  getBatchFeedStockSummary,
  getBatchInwardDateWindow,
  getLiveFeedStockByHouseSex,
} from '../services/inventory.service.js';
import {
  assertIsoDate,
  assertManagerHouseAccess,
  assertNotFutureDate,
  assertSafeDecimalKg,
  parseOptionalIsoDate,
  resolveScopedHouseId,
  sanitizeOptionalText,
} from '../utils/validation.js';

function normalizeQuantityKg(value: unknown): string {
  return assertSafeDecimalKg(value, 'Feed stock quantity (kg)');
}

function parseBirdSex(value: unknown): 'female' | 'male' | null {
  return value === 'female' ? 'female' : value === 'male' ? 'male' : null;
}

export async function listFeedStock(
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
    if (batchId && Number.isInteger(batchId) && batchId > 0) {
      const [batch] = await db
        .select({
          id: flockBatches.id,
          houseId: flockBatches.houseId,
          status: flockBatches.status,
          placementDate: flockBatches.placementDate,
          closedDate: flockBatches.closedDate,
        })
        .from(flockBatches)
        .where(eq(flockBatches.id, batchId))
        .limit(1);

      if (!batch) {
        res.status(200).json({ records: [], totals: { kg: '0.00', bags: '0.00' } });
        return;
      }
      const window = await getBatchInwardDateWindow(batch);
      conditions.push(eq(feedStockEntries.houseId, batch.houseId));
      conditions.push(gte(feedStockEntries.entryDate, window.startDate));
      if (window.endDate) {
        conditions.push(lte(feedStockEntries.entryDate, window.endDate));
      }
    } else if (houseId && Number.isInteger(houseId) && houseId > 0) {
      conditions.push(eq(feedStockEntries.houseId, houseId));
    }
    if (birdSex) {
      conditions.push(eq(feedStockEntries.birdSex, birdSex));
    }
    if (startDate) {
      conditions.push(gte(feedStockEntries.entryDate, startDate));
    }
    if (endDate) {
      conditions.push(lte(feedStockEntries.entryDate, endDate));
    }

    const rows = await db
      .select({
        id: feedStockEntries.id,
        entryDate: feedStockEntries.entryDate,
        houseId: feedStockEntries.houseId,
        houseName: houses.houseName,
        birdSex: feedStockEntries.birdSex,
        feedType: feedStockEntries.feedType,
        quantityKg: feedStockEntries.quantityKg,
        quantity: feedStockEntries.quantity,
        unit: feedStockEntries.unit,
        notes: feedStockEntries.notes,
        version: feedStockEntries.version,
        createdAt: feedStockEntries.createdAt,
        updatedAt: feedStockEntries.updatedAt,
      })
      .from(feedStockEntries)
      .innerJoin(houses, eq(feedStockEntries.houseId, houses.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(feedStockEntries.entryDate), desc(feedStockEntries.id));

    let totalKgCents = 0;
    for (const row of rows) {
      totalKgCents += Math.round(Number(row.quantityKg) * 100);
    }

    res.status(200).json({
      records: rows.map((row) => ({
        ...row,
        quantity: row.quantityKg,
        unit: 'kg' as const,
      })),
      totals: {
        kg: (totalKgCents / 100).toFixed(2),
        bags: '0.00',
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function createFeedStock(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = req.user!;
    const houseId = Number(req.body?.houseId);
    const entryDate = assertIsoDate(req.body?.entryDate, 'entryDate');
    assertNotFutureDate(entryDate, 'Entry date');
    const birdSex = parseBirdSex(req.body?.birdSex);
    const feedType =
      sanitizeOptionalText(req.body?.feedType, 'feedType', 80) ?? 'Breeder Feed';
    const quantityKg = normalizeQuantityKg(req.body?.quantityKg ?? req.body?.quantity);
    const notes = sanitizeOptionalText(req.body?.notes, 'notes', 1000);

    if (!Number.isInteger(houseId) || houseId <= 0) {
      throw new HttpError(400, 'Valid house is required.');
    }
    assertManagerHouseAccess(actor, houseId);
    if (!birdSex) {
      throw new HttpError(400, 'Bird sex (female or male) is required.');
    }

    const created = await db.transaction(async (tx) => {
      const [house] = await tx
        .select({ id: houses.id, houseName: houses.houseName })
        .from(houses)
        .where(eq(houses.id, houseId))
        .limit(1);

      if (!house) {
        throw new HttpError(404, 'Selected house not found.');
      }

      const [row] = await tx
        .insert(feedStockEntries)
        .values({
          entryDate,
          houseId: house.id,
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
        entityType: 'feed_stock',
        entityId: row.id,
        summaryText: `${actor.fullName} added Feed Stock (${entryDate}) for ${house.houseName} (${sexLabel}): ${quantityKg} kg (${feedType})`,
        previousValues: null,
        updatedValues: {
          house: house.houseName,
          birdSex: sexLabel,
          date: entryDate,
          feedType,
          quantityKg,
        },
      });

      return row;
    });

    res.status(201).json({ record: created });
  } catch (err) {
    next(err);
  }
}

export async function updateFeedStock(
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
      throw new HttpError(400, 'Invalid feed stock record ID.');
    }
    if (!Number.isInteger(version) || version < 1) {
      throw new HttpError(400, 'Valid record version is required.');
    }
    if (!birdSex) {
      throw new HttpError(400, 'Bird sex (female or male) is required.');
    }
    if (!reason) {
      throw new HttpError(400, 'Correction reason is required when editing feed stock.');
    }

    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(feedStockEntries)
        .where(eq(feedStockEntries.id, id))
        .limit(1);

      if (!existing) {
        throw new HttpError(404, 'Feed stock record not found.');
      }

      const [house] = await tx
        .select({ houseName: houses.houseName })
        .from(houses)
        .where(eq(houses.id, existing.houseId))
        .limit(1);

      const [row] = await tx
        .update(feedStockEntries)
        .set({
          birdSex,
          feedType,
          quantity: quantityKg,
          quantityKg,
          unit: 'kg',
          notes,
          updatedBy: actor.id,
          version: existing.version + 1,
          updatedAt: new Date(),
        })
        .where(and(eq(feedStockEntries.id, id), eq(feedStockEntries.version, version)))
        .returning();

      if (!row) {
        throw new HttpError(409, 'Feed stock record was modified concurrently. Please refresh.');
      }

      await writeAuditLog(tx, {
        actor,
        action: 'UPDATE',
        entityType: 'feed_stock',
        entityId: row.id,
        summaryText: `${actor.fullName} updated Feed Stock (${existing.entryDate}) for ${house?.houseName ?? 'House'}`,
        previousValues: {
          birdSex: existing.birdSex === 'female' ? 'Female' : 'Male',
          feedType: existing.feedType,
          quantityKg: existing.quantityKg,
        },
        updatedValues: {
          birdSex: row.birdSex === 'female' ? 'Female' : 'Male',
          feedType: row.feedType,
          quantityKg: row.quantityKg,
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

/**
 * Computes feed stock balance in kg grouped by House and Bird Sex (female / male)
 * via the shared inventory service so Dashboard and Reports stay in sync.
 */
export async function getFeedStockSummary(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = req.user!;
    const rawHouseId = req.query.houseId ? Number(req.query.houseId) : null;
    const scopedHouseId = resolveScopedHouseId(actor, rawHouseId);
    const batchIdFilter = req.query.batchId ? Number(req.query.batchId) : null;
    const validBatchId =
      actor.role === 'manager'
        ? null
        : batchIdFilter && Number.isInteger(batchIdFilter) && batchIdFilter > 0
          ? batchIdFilter
          : null;

    const items = validBatchId
      ? await getBatchFeedStockSummary(validBatchId)
      : await getLiveFeedStockByHouseSex({ houseId: scopedHouseId });

    const summary = items.map((item) => ({
      houseId: item.houseId,
      houseCode: item.houseCode,
      houseName: item.houseName,
      birdSex: item.birdSex,
      hasInwardEntries: item.hasInwardEntries,
      isClosedBatch: item.isClosedBatch,
      inwardKg: item.inwardKg.toFixed(2),
      usedKg: item.usedKg.toFixed(2),
      remainingKg: item.remainingKg === null ? null : item.remainingKg.toFixed(2),
      inwardBags: '0.00',
      usedBags: '0.00',
      remainingBags: '0.00',
    }));

    res.status(200).json({ summary });
  } catch (err) {
    next(err);
  }
}
