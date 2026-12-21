import { and, desc, eq, gte, lte } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.js';
import { feedConsumptionRecords, flockBatches, houses } from '../db/schema/index.js';
import { HttpError } from '../middleware/errorHandler.js';
import { writeAuditLog } from '../services/audit.service.js';

function normalizeQuantity(value: unknown): string {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    throw new HttpError(400, 'Feed quantity must be greater than 0.');
  }
  return num.toFixed(2);
}

function parseBirdSex(value: unknown): 'female' | 'male' | null {
  return value === 'female' ? 'female' : value === 'male' ? 'male' : null;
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
      conditions.push(eq(feedConsumptionRecords.houseId, houseId));
    }
    if (batchId && Number.isInteger(batchId) && batchId > 0) {
      conditions.push(eq(feedConsumptionRecords.batchId, batchId));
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
        feedDate: feedConsumptionRecords.feedDate,
        birdSex: feedConsumptionRecords.birdSex,
        feedType: feedConsumptionRecords.feedType,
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

    // Strict unit isolation: bags and kg are summed separately, never combined
    let totalBagsCents = 0;
    let totalKgCents = 0;
    for (const row of rows) {
      const scaled = Math.round(Number(row.quantity) * 100);
      if (row.unit === 'bags') {
        totalBagsCents += scaled;
      } else {
        totalKgCents += scaled;
      }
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

export async function createFeedConsumption(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = req.user!;
    const batchId = Number(req.body?.batchId);
    const feedDate = typeof req.body?.feedDate === 'string' ? req.body.feedDate.trim() : '';
    const birdSex = parseBirdSex(req.body?.birdSex) ?? 'female';
    const feedType = typeof req.body?.feedType === 'string' ? req.body.feedType.trim() : '';
    const unit = req.body?.unit === 'bags' ? 'bags' : req.body?.unit === 'kg' ? 'kg' : null;
    const quantity = normalizeQuantity(req.body?.quantity);
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() || null : null;

    if (!Number.isInteger(batchId) || batchId <= 0) {
      throw new HttpError(400, 'Valid flock batch is required.');
    }
    if (!feedDate || !feedType || !unit) {
      throw new HttpError(400, 'Feed date, feed type, and unit (bags or kg) are required.');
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
        .insert(feedConsumptionRecords)
        .values({
          houseId: batch.houseId,
          batchId: batch.id,
          feedDate,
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
        entityType: 'feed_consumption',
        entityId: row.id,
        summaryText: `${actor.fullName} logged Feed Used (${feedDate}) for ${batch.houseName} · ${batch.batchCode} (${sexLabel}): ${quantity} ${unit} (${feedType})`,
        previousValues: null,
        updatedValues: {
          house: batch.houseName,
          batch: batch.batchCode,
          birdSex: sexLabel,
          date: feedDate,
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
    const feedType = typeof req.body?.feedType === 'string' ? req.body.feedType.trim() : '';
    const unit = req.body?.unit === 'bags' ? 'bags' : req.body?.unit === 'kg' ? 'kg' : null;
    const quantity = normalizeQuantity(req.body?.quantity);
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() || null : null;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid feed record ID.');
    }
    if (!Number.isInteger(version) || version < 1) {
      throw new HttpError(400, 'Valid record version is required.');
    }
    if (!feedType || !unit) {
      throw new HttpError(400, 'Feed type and unit (bags or kg) are required.');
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
        .select({ batchCode: flockBatches.batchCode, houseName: houses.houseName })
        .from(flockBatches)
        .innerJoin(houses, eq(flockBatches.houseId, houses.id))
        .where(eq(flockBatches.id, existing.batchId))
        .limit(1);

      const nextBirdSex = birdSex ?? existing.birdSex;

      const [row] = await tx
        .update(feedConsumptionRecords)
        .set({
          birdSex: nextBirdSex,
          feedType,
          quantity,
          unit,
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
