import { and, asc, eq, gte, lte, ne, sql } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.js';
import {
  eggProductionRecords,
  eggSales,
  feedConsumptionRecords,
  feedStockEntries,
  flockBatches,
  houses,
  mortalityRecords,
} from '../db/schema/index.js';
import {
  calculateFlockAge,
  getDateRangeBounds,
  getTodayIsoDate,
  type DashboardRange,
} from '../utils/calculations.js';
import { parseOptionalIsoDate } from '../utils/validation.js';

const VALID_RANGES: DashboardRange[] = ['today', 'last_7_days', 'this_month', 'cumulative'];

export async function getDashboard(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawRange = typeof req.query.range === 'string' ? req.query.range : 'today';
    const range: DashboardRange = VALID_RANGES.includes(rawRange as DashboardRange)
      ? (rawRange as DashboardRange)
      : 'today';
    const referenceDate =
      parseOptionalIsoDate(req.query.date, 'date') ?? getTodayIsoDate();
    const houseIdFilter = req.query.houseId ? Number(req.query.houseId) : null;
    const validHouseId =
      houseIdFilter && Number.isInteger(houseIdFilter) && houseIdFilter > 0
        ? houseIdFilter
        : null;

    const { startDate, endDate } = getDateRangeBounds(range, referenceDate);

    // 1. Active houses & active batches
    const activeHousesList = await db
      .select({
        id: houses.id,
        houseCode: houses.houseCode,
        houseName: houses.houseName,
      })
      .from(houses)
      .where(
        validHouseId
          ? and(eq(houses.isActive, true), eq(houses.id, validHouseId))
          : eq(houses.isActive, true),
      )
      .orderBy(asc(houses.houseCode), asc(houses.id));

    const batchConditions = [eq(flockBatches.status, 'active'), eq(houses.isActive, true)];
    if (validHouseId) {
      batchConditions.push(eq(flockBatches.houseId, validHouseId));
    }

    const activeBatches = await db
      .select({
        id: flockBatches.id,
        houseId: flockBatches.houseId,
        houseCode: houses.houseCode,
        houseName: houses.houseName,
        primarySupervisorName: houses.primarySupervisorName,
        batchCode: flockBatches.batchCode,
        placementDate: flockBatches.placementDate,
        startingAgeWeeks: flockBatches.startingAgeWeeks,
        initialFemales: flockBatches.initialFemales,
        initialMales: flockBatches.initialMales,
      })
      .from(flockBatches)
      .innerJoin(houses, eq(flockBatches.houseId, houses.id))
      .where(and(...batchConditions))
      .orderBy(asc(houses.houseCode), asc(flockBatches.id));

    // 2. Mortality & culls up to endDate
    const allMortality = await db
      .select({
        batchId: mortalityRecords.batchId,
        mortalityDate: mortalityRecords.mortalityDate,
        femalesCount: mortalityRecords.femalesCount,
        malesCount: mortalityRecords.malesCount,
        femaleCulls: mortalityRecords.femaleCulls,
        maleCulls: mortalityRecords.maleCulls,
      })
      .from(mortalityRecords)
      .where(lte(mortalityRecords.mortalityDate, endDate));

    // 3. Egg production in range (all 5 categories, excluding soft-voided)
    const eggConditions = [
      eq(eggProductionRecords.isDeleted, false),
      lte(eggProductionRecords.collectionDate, endDate),
    ];
    if (startDate) {
      eggConditions.push(gte(eggProductionRecords.collectionDate, startDate));
    }
    if (validHouseId) {
      eggConditions.push(eq(eggProductionRecords.houseId, validHouseId));
    }
    const periodEggs = await db
      .select({
        houseId: eggProductionRecords.houseId,
        batchId: eggProductionRecords.batchId,
        hatchingEggs: eggProductionRecords.hatchingEggs,
        commercialEggs: eggProductionRecords.commercialEggs,
        jumboEggs: eggProductionRecords.jumboEggs,
        crackEggs: eggProductionRecords.crackEggs,
        kachaEggs: eggProductionRecords.kachaEggs,
      })
      .from(eggProductionRecords)
      .where(and(...eggConditions));

    // 4. Feed consumption in range (kg)
    const feedConditions = [lte(feedConsumptionRecords.feedDate, endDate)];
    if (startDate) {
      feedConditions.push(gte(feedConsumptionRecords.feedDate, startDate));
    }
    const periodFeed = await db
      .select({
        batchId: feedConsumptionRecords.batchId,
        quantityKg: feedConsumptionRecords.quantityKg,
      })
      .from(feedConsumptionRecords)
      .where(and(...feedConditions));

    // 5. Remaining HE Stock (live active batches only — excludes closed historical batches)
    const heProdConditions = [
      eq(eggProductionRecords.isDeleted, false),
      eq(flockBatches.status, 'active'),
    ];
    if (validHouseId) {
      heProdConditions.push(eq(eggProductionRecords.houseId, validHouseId));
    }
    const [heProdRow] = await db
      .select({
        totalHeProduced: sql<number>`COALESCE(SUM(${eggProductionRecords.hatchingEggs}), 0)::int`,
      })
      .from(eggProductionRecords)
      .innerJoin(flockBatches, eq(eggProductionRecords.batchId, flockBatches.id))
      .where(and(...heProdConditions));

    const heSalesConditions = [eq(flockBatches.status, 'active')];
    if (validHouseId) {
      heSalesConditions.push(eq(eggSales.houseId, validHouseId));
    }
    const [heSalesRow] = await db
      .select({
        totalHeDispatched: sql<number>`COALESCE(SUM(${eggSales.quantity}), 0)::int`,
      })
      .from(eggSales)
      .innerJoin(flockBatches, eq(eggSales.batchId, flockBatches.id))
      .where(and(...heSalesConditions));

    const totalHeProduced = Number(heProdRow?.totalHeProduced ?? 0);
    const totalHeDispatched = Number(heSalesRow?.totalHeDispatched ?? 0);
    const remainingHeStock = totalHeProduced - totalHeDispatched;

    // 6. Remaining Feed Stock (kg) by House & Bird Sex (excluding closed historical batches)
    const allInwardFeed = await db
      .select({
        houseId: feedStockEntries.houseId,
        birdSex: feedStockEntries.birdSex,
        quantityKg: feedStockEntries.quantityKg,
      })
      .from(feedStockEntries);

    const allUsedFeed = await db
      .select({
        houseId: feedConsumptionRecords.houseId,
        birdSex: feedConsumptionRecords.birdSex,
        quantityKg: feedConsumptionRecords.quantityKg,
      })
      .from(feedConsumptionRecords)
      .innerJoin(flockBatches, eq(feedConsumptionRecords.batchId, flockBatches.id))
      .where(ne(flockBatches.status, 'closed'));

    const feedStockByHouseSex = activeHousesList.flatMap((house) =>
      (['female', 'male'] as const).map((birdSex) => {
        let inwardKgCents = 0;
        for (const r of allInwardFeed) {
          if (r.houseId === house.id && r.birdSex === birdSex) {
            inwardKgCents += Math.round(Number(r.quantityKg) * 100);
          }
        }
        let usedKgCents = 0;
        for (const r of allUsedFeed) {
          if (r.houseId === house.id && r.birdSex === birdSex) {
            usedKgCents += Math.round(Number(r.quantityKg) * 100);
          }
        }
        return {
          houseId: house.id,
          houseCode: house.houseCode,
          houseName: house.houseName,
          birdSex,
          hasInwardEntries: inwardKgCents > 0,
          inwardKg: Number((inwardKgCents / 100).toFixed(2)),
          usedKg: Number((usedKgCents / 100).toFixed(2)),
          remainingKg: Number(((inwardKgCents - usedKgCents) / 100).toFixed(2)),
        };
      }),
    );

    // 7. House-wise Egg Breakdown
    const eggsByHouse = activeHousesList.map((house) => {
      const houseEggs = periodEggs.filter((e) => e.houseId === house.id);
      const hatching = houseEggs.reduce((acc, e) => acc + e.hatchingEggs, 0);
      const commercial = houseEggs.reduce((acc, e) => acc + e.commercialEggs, 0);
      const jumbo = houseEggs.reduce((acc, e) => acc + e.jumboEggs, 0);
      const crack = houseEggs.reduce((acc, e) => acc + e.crackEggs, 0);
      const kacha = houseEggs.reduce((acc, e) => acc + e.kachaEggs, 0);
      const commercialDisplay = commercial + jumbo;
      const rejectTotal = crack + kacha;
      const total = hatching + commercial + jumbo + crack + kacha;

      return {
        houseId: house.id,
        houseCode: house.houseCode,
        houseName: house.houseName,
        total,
        hatching,
        commercialDisplay,
        commercial,
        jumbo,
        rejectTotal,
        crack,
        kacha,
      };
    });

    const totalHatching = eggsByHouse.reduce((acc, h) => acc + h.hatching, 0);
    const totalCommercial = eggsByHouse.reduce((acc, h) => acc + h.commercial, 0);
    const totalJumbo = eggsByHouse.reduce((acc, h) => acc + h.jumbo, 0);
    const totalCrack = eggsByHouse.reduce((acc, h) => acc + h.crack, 0);
    const totalKacha = eggsByHouse.reduce((acc, h) => acc + h.kacha, 0);
    const totalCommercialDisplay = totalCommercial + totalJumbo;
    const totalReject = totalCrack + totalKacha;
    const totalEggs = totalHatching + totalCommercialDisplay + totalReject;

    // 8. Assemble per-batch metrics & farm-level flock totals
    const batches = activeBatches.map((batch) => {
      const batchMortality = allMortality.filter((m) => m.batchId === batch.id);

      // Opening live on referenceDate = initial - (mortality + culls) strictly before referenceDate
      const beforeRef = batchMortality.filter((m) => m.mortalityDate < referenceDate);
      const openingFemaleDepletion = beforeRef.reduce(
        (acc, m) => acc + m.femalesCount + m.femaleCulls,
        0,
      );
      const openingMaleDepletion = beforeRef.reduce(
        (acc, m) => acc + m.malesCount + m.maleCulls,
        0,
      );
      const openingLiveFemales = Math.max(0, batch.initialFemales - openingFemaleDepletion);
      const openingLiveMales = Math.max(0, batch.initialMales - openingMaleDepletion);

      // Cumulative up to endDate
      const cumulativeFemaleDeaths = batchMortality.reduce((acc, m) => acc + m.femalesCount, 0);
      const cumulativeMaleDeaths = batchMortality.reduce((acc, m) => acc + m.malesCount, 0);
      const cumulativeFemaleCulls = batchMortality.reduce((acc, m) => acc + m.femaleCulls, 0);
      const cumulativeMaleCulls = batchMortality.reduce((acc, m) => acc + m.maleCulls, 0);

      // Period mortality & culls
      const periodMort = startDate
        ? batchMortality.filter((m) => m.mortalityDate >= startDate && m.mortalityDate <= endDate)
        : batchMortality;
      const periodFemaleDeaths = periodMort.reduce((acc, m) => acc + m.femalesCount, 0);
      const periodMaleDeaths = periodMort.reduce((acc, m) => acc + m.malesCount, 0);
      const periodFemaleCulls = periodMort.reduce((acc, m) => acc + m.femaleCulls, 0);
      const periodMaleCulls = periodMort.reduce((acc, m) => acc + m.maleCulls, 0);

      // Eggs
      const batchEggs = periodEggs.filter((e) => e.batchId === batch.id);
      const hatchingEggs = batchEggs.reduce((acc, e) => acc + e.hatchingEggs, 0);
      const commercialEggs = batchEggs.reduce((acc, e) => acc + e.commercialEggs, 0);
      const jumboEggs = batchEggs.reduce((acc, e) => acc + e.jumboEggs, 0);
      const crackEggs = batchEggs.reduce((acc, e) => acc + e.crackEggs, 0);
      const kachaEggs = batchEggs.reduce((acc, e) => acc + e.kachaEggs, 0);
      const commercialDisplay = commercialEggs + jumboEggs;
      const rejectTotal = crackEggs + kachaEggs;
      const batchTotalEggs = hatchingEggs + commercialDisplay + rejectTotal;

      // Feed (kg)
      const batchFeed = periodFeed.filter((f) => f.batchId === batch.id);
      let kgScaled = 0;
      for (const f of batchFeed) {
        kgScaled += Math.round(Number(f.quantityKg) * 100);
      }

      const flockAge = calculateFlockAge(
        batch.placementDate,
        batch.startingAgeWeeks,
        referenceDate,
      );

      return {
        ...batch,
        flockAgeLabel: flockAge.label,
        openingLiveFemales,
        openingLiveMales,
        currentLiveFemales: Math.max(
          0,
          batch.initialFemales - (cumulativeFemaleDeaths + cumulativeFemaleCulls),
        ),
        currentLiveMales: Math.max(
          0,
          batch.initialMales - (cumulativeMaleDeaths + cumulativeMaleCulls),
        ),
        periodFemaleDeaths,
        periodMaleDeaths,
        periodFemaleCulls,
        periodMaleCulls,
        cumulativeFemaleDeaths,
        cumulativeMaleDeaths,
        cumulativeFemaleCulls,
        cumulativeMaleCulls,
        hatchingEggs,
        commercialEggs,
        jumboEggs,
        crackEggs,
        kachaEggs,
        commercialDisplay,
        rejectEggs: rejectTotal,
        rejectTotal,
        totalEggs: batchTotalEggs,
        feedBags: 0,
        feedKg: Number((kgScaled / 100).toFixed(2)),
      };
    });

    const flockSummary = {
      openingLiveFemales: batches.reduce((acc, b) => acc + b.openingLiveFemales, 0),
      openingLiveMales: batches.reduce((acc, b) => acc + b.openingLiveMales, 0),
      currentLiveFemales: batches.reduce((acc, b) => acc + b.currentLiveFemales, 0),
      currentLiveMales: batches.reduce((acc, b) => acc + b.currentLiveMales, 0),
      periodFemaleMortality: batches.reduce((acc, b) => acc + b.periodFemaleDeaths, 0),
      periodMaleMortality: batches.reduce((acc, b) => acc + b.periodMaleDeaths, 0),
      periodFemaleCulls: batches.reduce((acc, b) => acc + b.periodFemaleCulls, 0),
      periodMaleCulls: batches.reduce((acc, b) => acc + b.periodMaleCulls, 0),
      cumulativeFemaleMortality: batches.reduce((acc, b) => acc + b.cumulativeFemaleDeaths, 0),
      cumulativeMaleMortality: batches.reduce((acc, b) => acc + b.cumulativeMaleDeaths, 0),
      cumulativeFemaleCulls: batches.reduce((acc, b) => acc + b.cumulativeFemaleCulls, 0),
      cumulativeMaleCulls: batches.reduce((acc, b) => acc + b.cumulativeMaleCulls, 0),
    };

    res.status(200).json({
      range,
      referenceDate,
      startDate,
      endDate,
      totalHouses: activeHousesList.length,
      activeBatchesCount: batches.length,
      eggs: {
        total: totalEggs,
        hatching: totalHatching,
        commercialDisplay: totalCommercialDisplay,
        commercial: totalCommercial,
        jumbo: totalJumbo,
        rejectTotal: totalReject,
        crack: totalCrack,
        kacha: totalKacha,
        byHouse: eggsByHouse,
      },
      heStock: {
        totalProduced: totalHeProduced,
        totalDispatched: totalHeDispatched,
        remainingHeStock,
      },
      feedStockByHouseSex,
      flock: flockSummary,
      // Kept zeroed for legacy frontend compatibility until Phase B
      attendance: {
        totalActiveStaff: 0,
        present: 0,
        halfDay: 0,
        absent: 0,
        leave: 0,
      },
      batches,
    });
  } catch (err) {
    next(err);
  }
}
