import { and, asc, eq, gte, inArray, lte } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.js';
import {
  eggProductionRecords,
  feedConsumptionRecords,
  flockBatches,
  houses,
  mortalityRecords,
} from '../db/schema/index.js';
import {
  getHeStockSummary,
  getLiveFeedStockByHouseSex,
} from '../services/inventory.service.js';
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

    const batchConditions = [eq(flockBatches.status, 'active'), eq(houses.isActive, true)];
    if (validHouseId) {
      batchConditions.push(eq(flockBatches.houseId, validHouseId));
    }

    const eggConditions = [
      eq(eggProductionRecords.isDeleted, false),
      eq(flockBatches.status, 'active'),
      lte(eggProductionRecords.collectionDate, endDate),
    ];
    if (startDate) {
      eggConditions.push(gte(eggProductionRecords.collectionDate, startDate));
    }
    if (validHouseId) {
      eggConditions.push(eq(eggProductionRecords.houseId, validHouseId));
    }

    const feedConditions = [lte(feedConsumptionRecords.feedDate, endDate)];
    if (startDate) {
      feedConditions.push(gte(feedConsumptionRecords.feedDate, startDate));
    }
    if (validHouseId) {
      feedConditions.push(eq(feedConsumptionRecords.houseId, validHouseId));
    }

    // Parallelize independent DB queries
    const [
      activeHousesList,
      activeBatches,
      periodEggs,
      periodFeed,
      heStockSummary,
      feedStockItems,
    ] = await Promise.all([
      db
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
        .orderBy(asc(houses.houseCode), asc(houses.id)),
      db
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
        .orderBy(asc(houses.houseCode), asc(flockBatches.id)),
      db
        .select({
          houseId: eggProductionRecords.houseId,
          batchId: eggProductionRecords.batchId,
          collectionDate: eggProductionRecords.collectionDate,
          hatchingEggs: eggProductionRecords.hatchingEggs,
          commercialEggs: eggProductionRecords.commercialEggs,
          jumboEggs: eggProductionRecords.jumboEggs,
          crackEggs: eggProductionRecords.crackEggs,
          kachaEggs: eggProductionRecords.kachaEggs,
        })
        .from(eggProductionRecords)
        .innerJoin(flockBatches, eq(eggProductionRecords.batchId, flockBatches.id))
        .where(and(...eggConditions)),
      db
        .select({
          batchId: feedConsumptionRecords.batchId,
          quantityKg: feedConsumptionRecords.quantityKg,
        })
        .from(feedConsumptionRecords)
        .where(and(...feedConditions)),
      getHeStockSummary({ houseId: validHouseId }),
      getLiveFeedStockByHouseSex({ houseId: validHouseId }),
    ]);

    // Fetch mortality & culls scoped strictly to active batches up to endDate
    const activeBatchIds = activeBatches.map((b) => b.id);
    const allMortality =
      activeBatchIds.length > 0
        ? await db
            .select({
              batchId: mortalityRecords.batchId,
              mortalityDate: mortalityRecords.mortalityDate,
              femalesCount: mortalityRecords.femalesCount,
              malesCount: mortalityRecords.malesCount,
              femaleCulls: mortalityRecords.femaleCulls,
              maleCulls: mortalityRecords.maleCulls,
            })
            .from(mortalityRecords)
            .where(
              and(
                inArray(mortalityRecords.batchId, activeBatchIds),
                lte(mortalityRecords.mortalityDate, endDate),
              ),
            )
        : [];

    const mortalityByBatch = new Map<number, typeof allMortality>();
    for (const m of allMortality) {
      const list = mortalityByBatch.get(m.batchId);
      if (list) list.push(m);
      else mortalityByBatch.set(m.batchId, [m]);
    }

    const totalHeProduced = heStockSummary.totalHeProduced;
    const totalHeDispatched = heStockSummary.totalHeDispatched;
    const remainingHeStock = heStockSummary.remainingHeStock;

    const feedStockByHouseSex = feedStockItems.map((item) => ({
      houseId: item.houseId,
      houseCode: item.houseCode,
      houseName: item.houseName,
      birdSex: item.birdSex,
      hasInwardEntries: item.hasInwardEntries,
      inwardKg: item.inwardKg,
      usedKg: item.usedKg,
      remainingKg: item.remainingKg ?? 0,
    }));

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
      const batchMortality = mortalityByBatch.get(batch.id) ?? [];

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

      // Eggs + Period Hen-Days (sum of daily opening live females across each distinct recorded day)
      const batchEggs = periodEggs.filter((e) => e.batchId === batch.id);
      const distinctEggDates = new Set<string>();
      for (const e of batchEggs) {
        distinctEggDates.add(e.collectionDate);
      }
      let periodHenDays = 0;
      for (const eggDate of distinctEggDates) {
        const depletionBeforeDay = batchMortality
          .filter((m) => m.mortalityDate < eggDate)
          .reduce((acc, m) => acc + m.femalesCount + m.femaleCulls, 0);
        periodHenDays += Math.max(0, batch.initialFemales - depletionBeforeDay);
      }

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
        periodHenDays,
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
        feedKg: Number((kgScaled / 100).toFixed(2)),
      };
    });

    const flockSummary = {
      openingLiveFemales: batches.reduce((acc, b) => acc + b.openingLiveFemales, 0),
      openingLiveMales: batches.reduce((acc, b) => acc + b.openingLiveMales, 0),
      periodHenDays: batches.reduce((acc, b) => acc + b.periodHenDays, 0),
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
      batches,
    });
  } catch (err) {
    next(err);
  }
}
