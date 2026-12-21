import { desc, eq } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.js';
import {
  eggProductionRecords,
  eggSales,
  feedStockEntries,
  flockBatches,
  houses,
  users,
} from '../db/schema/index.js';

export interface NotificationFeedItem {
  id: string;
  type: 'daily_production' | 'feed_received' | 'he_dispatch';
  entityId: number;
  eventDate: string;
  houseId: number | null;
  houseName: string | null;
  batchCode: string | null;
  title: string;
  summary: string;
  actorName: string;
  createdAt: Date;
  metadata: Record<string, unknown>;
}

export async function listNotifications(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawLimit = req.query.limit ? Number(req.query.limit) : 30;
    const limit =
      Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 30;

    const [prodRows, feedRows, salesRows] = await Promise.all([
      db
        .select({
          id: eggProductionRecords.id,
          collectionDate: eggProductionRecords.collectionDate,
          houseId: eggProductionRecords.houseId,
          houseName: houses.houseName,
          batchCode: flockBatches.batchCode,
          hatchingEggs: eggProductionRecords.hatchingEggs,
          commercialEggs: eggProductionRecords.commercialEggs,
          jumboEggs: eggProductionRecords.jumboEggs,
          crackEggs: eggProductionRecords.crackEggs,
          kachaEggs: eggProductionRecords.kachaEggs,
          actorName: users.fullName,
          createdAt: eggProductionRecords.createdAt,
        })
        .from(eggProductionRecords)
        .innerJoin(houses, eq(eggProductionRecords.houseId, houses.id))
        .innerJoin(flockBatches, eq(eggProductionRecords.batchId, flockBatches.id))
        .innerJoin(users, eq(eggProductionRecords.createdBy, users.id))
        .where(eq(eggProductionRecords.isDeleted, false))
        .orderBy(desc(eggProductionRecords.createdAt))
        .limit(limit),

      db
        .select({
          id: feedStockEntries.id,
          entryDate: feedStockEntries.entryDate,
          houseId: feedStockEntries.houseId,
          houseName: houses.houseName,
          birdSex: feedStockEntries.birdSex,
          feedType: feedStockEntries.feedType,
          quantityKg: feedStockEntries.quantityKg,
          actorName: users.fullName,
          createdAt: feedStockEntries.createdAt,
        })
        .from(feedStockEntries)
        .innerJoin(houses, eq(feedStockEntries.houseId, houses.id))
        .innerJoin(users, eq(feedStockEntries.createdBy, users.id))
        .orderBy(desc(feedStockEntries.createdAt))
        .limit(limit),

      db
        .select({
          id: eggSales.id,
          saleDate: eggSales.saleDate,
          houseId: eggSales.houseId,
          houseName: houses.houseName,
          batchCode: flockBatches.batchCode,
          quantity: eggSales.quantity,
          vehicleNumber: eggSales.vehicleNumber,
          buyerParty: eggSales.buyerParty,
          actorName: users.fullName,
          createdAt: eggSales.createdAt,
        })
        .from(eggSales)
        .leftJoin(houses, eq(eggSales.houseId, houses.id))
        .leftJoin(flockBatches, eq(eggSales.batchId, flockBatches.id))
        .innerJoin(users, eq(eggSales.createdBy, users.id))
        .orderBy(desc(eggSales.createdAt))
        .limit(limit),
    ]);

    const feed: NotificationFeedItem[] = [
      ...prodRows.map((row) => {
        const totalEggs =
          row.hatchingEggs +
          row.commercialEggs +
          row.jumboEggs +
          row.crackEggs +
          row.kachaEggs;
        return {
          id: `daily_production:${row.id}`,
          type: 'daily_production' as const,
          entityId: row.id,
          eventDate: row.collectionDate,
          houseId: row.houseId,
          houseName: row.houseName,
          batchCode: row.batchCode,
          title: `Daily Production · ${row.houseName}`,
          summary: `${row.actorName} logged ${totalEggs.toLocaleString()} eggs (${row.hatchingEggs.toLocaleString()} HE) for ${row.houseName} · ${row.batchCode}`,
          actorName: row.actorName,
          createdAt: row.createdAt,
          metadata: {
            hatchingEggs: row.hatchingEggs,
            commercialEggs: row.commercialEggs,
            jumboEggs: row.jumboEggs,
            crackEggs: row.crackEggs,
            kachaEggs: row.kachaEggs,
            totalEggs,
          },
        };
      }),

      ...feedRows.map((row) => {
        const sexLabel = row.birdSex === 'female' ? 'Female' : 'Male';
        return {
          id: `feed_received:${row.id}`,
          type: 'feed_received' as const,
          entityId: row.id,
          eventDate: row.entryDate,
          houseId: row.houseId,
          houseName: row.houseName,
          batchCode: null,
          title: `Feed Received · ${row.houseName}`,
          summary: `${row.actorName} received ${row.quantityKg} kg (${sexLabel} · ${row.feedType}) for ${row.houseName}`,
          actorName: row.actorName,
          createdAt: row.createdAt,
          metadata: {
            birdSex: row.birdSex,
            feedType: row.feedType,
            quantityKg: row.quantityKg,
          },
        };
      }),

      ...salesRows.map((row) => ({
        id: `he_dispatch:${row.id}`,
        type: 'he_dispatch' as const,
        entityId: row.id,
        eventDate: row.saleDate,
        houseId: row.houseId,
        houseName: row.houseName,
        batchCode: row.batchCode,
        title: `HE Dispatch${row.buyerParty ? ` · ${row.buyerParty}` : ''}`,
        summary: `${row.actorName} dispatched ${row.quantity.toLocaleString()} Hatching Eggs${row.houseName ? ` from ${row.houseName}` : ''}${row.buyerParty ? ` to ${row.buyerParty}` : ''}${row.vehicleNumber ? ` (${row.vehicleNumber})` : ''}`,
        actorName: row.actorName,
        createdAt: row.createdAt,
        metadata: {
          quantity: row.quantity,
          buyerParty: row.buyerParty,
          vehicleNumber: row.vehicleNumber,
        },
      })),
    ];

    feed.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    res.status(200).json({
      notifications: feed.slice(0, limit),
    });
  } catch (err) {
    next(err);
  }
}
