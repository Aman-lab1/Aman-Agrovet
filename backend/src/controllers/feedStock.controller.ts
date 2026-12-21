import { and, asc, desc, eq, gte, lte } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.js';
import {
  feedConsumptionRecords,
  feedStockEntries,
  houses,
} from '../db/schema/index.js';
import { HttpError } from '../middleware/errorHandler.js';
import { writeAuditLog } from '../services/audit.service.js';

function normalizeQuantity(value: unknown): string {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    throw new HttpError(400, 'Feed stock quantity must be greater than 0.');
  }
  return num.toFixed(2);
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
    const birdSex = parseBirdSex(req.query.birdSex);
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

    let totalBagsCents = 0;
    let totalKgCents = 0;
    for (const row of rows) {
      const scaled = Math.round(Number(row.quantity) * 100);
      if (row.unit === 'bags') totalBagsCents += scaled;
      else totalKgCents += scaled;
    }

    res.status(200).json({
      records: rows,
      totals: {
        bags: (totalBagsCents / 100).toFixed(2),
        kg: (totalKgCents / 100).toFixed(2),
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
    const entryDate = typeof req.body?.entryDate === 'string' ? req.body.entryDate.trim() : '';
    const birdSex = parseBirdSex(req.body?.birdSex);
    const feedType = typeof req.body?.feedType === 'string' ? req.body.feedType.trim() : '';
    const unit = req.body?.unit === 'bags' ? 'bags' : req.body?.unit === 'kg' ? 'kg' : null;
    const quantity = normalizeQuantity(req.body?.quantity);
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() || null : null;

    if (!Number.isInteger(houseId) || houseId <= 0) {
      throw new HttpError(400, 'Valid house is required.');
    }
    if (!entryDate || !birdSex || !feedType || !unit) {
      throw new HttpError(
        400,
        'Entry date, bird sex (female or male), feed type, and unit (bags or kg) are required.',
      );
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
          quantity,
          unit,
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
        summaryText: `${actor.fullName} added Feed Stock (${entryDate}) for ${house.houseName} (${sexLabel}): ${quantity} ${unit} (${feedType})`,
        previousValues: null,
        updatedValues: {
          house: house.houseName,
          birdSex: sexLabel,
          date: entryDate,
          feedType,
          quantity: `${quantity} ${unit}`,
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
    const feedType = typeof req.body?.feedType === 'string' ? req.body.feedType.trim() : '';
    const unit = req.body?.unit === 'bags' ? 'bags' : req.body?.unit === 'kg' ? 'kg' : null;
    const quantity = normalizeQuantity(req.body?.quantity);
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() || null : null;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid feed stock record ID.');
    }
    if (!Number.isInteger(version) || version < 1) {
      throw new HttpError(400, 'Valid record version is required.');
    }
    if (!birdSex || !feedType || !unit) {
      throw new HttpError(400, 'Bird sex, feed type, and unit (bags or kg) are required.');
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
          quantity,
          unit,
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
          quantity: `${existing.quantity} ${existing.unit}`,
        },
        updatedValues: {
          birdSex: row.birdSex === 'female' ? 'Female' : 'Male',
          feedType: row.feedType,
          quantity: `${row.quantity} ${row.unit}`,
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
 * Computes remaining stock (inward - consumption) grouped by House and Bird Sex,
 * keeping bags and kg strictly separate.
 */
export async function getFeedStockSummary(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const houseIdFilter = req.query.houseId ? Number(req.query.houseId) : null;

    const activeHouses = await db
      .select({
        id: houses.id,
        houseCode: houses.houseCode,
        houseName: houses.houseName,
      })
      .from(houses)
      .where(
        houseIdFilter && Number.isInteger(houseIdFilter) && houseIdFilter > 0
          ? and(eq(houses.isActive, true), eq(houses.id, houseIdFilter))
          : eq(houses.isActive, true),
      )
      .orderBy(asc(houses.houseCode), asc(houses.id));

    const inwardRows = await db
      .select({
        houseId: feedStockEntries.houseId,
        birdSex: feedStockEntries.birdSex,
        quantity: feedStockEntries.quantity,
        unit: feedStockEntries.unit,
      })
      .from(feedStockEntries);

    const usedRows = await db
      .select({
        houseId: feedConsumptionRecords.houseId,
        birdSex: feedConsumptionRecords.birdSex,
        quantity: feedConsumptionRecords.quantity,
        unit: feedConsumptionRecords.unit,
      })
      .from(feedConsumptionRecords);

    const summary = activeHouses.flatMap((house) =>
      (['female', 'male'] as const).map((birdSex) => {
        let inwardBags = 0;
        let inwardKg = 0;
        for (const r of inwardRows) {
          if (r.houseId === house.id && r.birdSex === birdSex) {
            const val = Math.round(Number(r.quantity) * 100);
            if (r.unit === 'bags') inwardBags += val;
            else inwardKg += val;
          }
        }

        let usedBags = 0;
        let usedKg = 0;
        for (const r of usedRows) {
          if (r.houseId === house.id && r.birdSex === birdSex) {
            const val = Math.round(Number(r.quantity) * 100);
            if (r.unit === 'bags') usedBags += val;
            else usedKg += val;
          }
        }

        return {
          houseId: house.id,
          houseCode: house.houseCode,
          houseName: house.houseName,
          birdSex,
          inwardBags: ((inwardBags) / 100).toFixed(2),
          inwardKg: ((inwardKg) / 100).toFixed(2),
          usedBags: ((usedBags) / 100).toFixed(2),
          usedKg: ((usedKg) / 100).toFixed(2),
          remainingBags: ((inwardBags - usedBags) / 100).toFixed(2),
          remainingKg: ((inwardKg - usedKg) / 100).toFixed(2),
        };
      }),
    );

    res.status(200).json({ summary });
  } catch (err) {
    next(err);
  }
}
