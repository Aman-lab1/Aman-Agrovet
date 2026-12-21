import { and, asc, eq, gte, lt, lte } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.js';
import {
  attendanceRecords,
  eggProductionRecords,
  employees,
  feedConsumptionRecords,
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
      typeof req.query.date === 'string' && req.query.date.trim()
        ? req.query.date.trim()
        : getTodayIsoDate();
    const houseIdFilter = req.query.houseId ? Number(req.query.houseId) : null;

    const { startDate, endDate } = getDateRangeBounds(range, referenceDate);

    // 1. Active houses & active batches
    const batchConditions = [eq(flockBatches.status, 'active'), eq(houses.isActive, true)];
    if (houseIdFilter && Number.isInteger(houseIdFilter) && houseIdFilter > 0) {
      batchConditions.push(eq(flockBatches.houseId, houseIdFilter));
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

    // 2. Mortality records up to referenceDate (for opening, period, and cumulative)
    const allMortality = await db
      .select({
        batchId: mortalityRecords.batchId,
        mortalityDate: mortalityRecords.mortalityDate,
        femalesCount: mortalityRecords.femalesCount,
        malesCount: mortalityRecords.malesCount,
      })
      .from(mortalityRecords)
      .where(lte(mortalityRecords.mortalityDate, endDate));

    // 3. Egg production in range (excluding soft-voided)
    const eggConditions = [
      eq(eggProductionRecords.isDeleted, false),
      lte(eggProductionRecords.collectionDate, endDate),
    ];
    if (startDate) {
      eggConditions.push(gte(eggProductionRecords.collectionDate, startDate));
    }
    const periodEggs = await db
      .select({
        batchId: eggProductionRecords.batchId,
        hatchingEggs: eggProductionRecords.hatchingEggs,
        commercialEggs: eggProductionRecords.commercialEggs,
        rejectEggs: eggProductionRecords.rejectEggs,
      })
      .from(eggProductionRecords)
      .where(and(...eggConditions));

    // 4. Feed consumption in range (bags and kg kept strictly isolated)
    const feedConditions = [lte(feedConsumptionRecords.feedDate, endDate)];
    if (startDate) {
      feedConditions.push(gte(feedConsumptionRecords.feedDate, startDate));
    }
    const periodFeed = await db
      .select({
        batchId: feedConsumptionRecords.batchId,
        quantity: feedConsumptionRecords.quantity,
        unit: feedConsumptionRecords.unit,
      })
      .from(feedConsumptionRecords)
      .where(and(...feedConditions));

    // 5. Attendance in range + active staff count
    const activeEmployees = await db
      .select({ id: employees.id })
      .from(employees)
      .where(eq(employees.status, 'active'));

    const attConditions = [lte(attendanceRecords.recordDate, endDate)];
    if (startDate) {
      attConditions.push(gte(attendanceRecords.recordDate, startDate));
    }
    if (houseIdFilter && Number.isInteger(houseIdFilter) && houseIdFilter > 0) {
      attConditions.push(eq(attendanceRecords.houseId, houseIdFilter));
    }
    const periodAttendance = await db
      .select({ status: attendanceRecords.status })
      .from(attendanceRecords)
      .where(and(...attConditions));

    const attendanceSummary = {
      totalActiveStaff: activeEmployees.length,
      present: 0,
      halfDay: 0,
      absent: 0,
      leave: 0,
    };
    for (const row of periodAttendance) {
      if (row.status === 'present') attendanceSummary.present += 1;
      else if (row.status === 'half_day') attendanceSummary.halfDay += 1;
      else if (row.status === 'absent') attendanceSummary.absent += 1;
      else if (row.status === 'leave') attendanceSummary.leave += 1;
    }

    // Also count total active houses
    const activeHousesList = await db
      .select({ id: houses.id })
      .from(houses)
      .where(
        houseIdFilter && Number.isInteger(houseIdFilter) && houseIdFilter > 0
          ? and(eq(houses.isActive, true), eq(houses.id, houseIdFilter))
          : eq(houses.isActive, true),
      );

    // Assemble house/batch metrics
    const batches = activeBatches.map((batch) => {
      const batchMortality = allMortality.filter((m) => m.batchId === batch.id);

      // Opening live on referenceDate = initial - mortality strictly before referenceDate
      const deathsBeforeRef = batchMortality.filter((m) => m.mortalityDate < referenceDate);
      const openingFemaleDeaths = deathsBeforeRef.reduce((acc, m) => acc + m.femalesCount, 0);
      const openingMaleDeaths = deathsBeforeRef.reduce((acc, m) => acc + m.malesCount, 0);
      const openingLiveFemales = Math.max(0, batch.initialFemales - openingFemaleDeaths);
      const openingLiveMales = Math.max(0, batch.initialMales - openingMaleDeaths);

      // Cumulative up to endDate
      const cumulativeFemaleDeaths = batchMortality.reduce((acc, m) => acc + m.femalesCount, 0);
      const cumulativeMaleDeaths = batchMortality.reduce((acc, m) => acc + m.malesCount, 0);

      // Period deaths
      const periodMort = startDate
        ? batchMortality.filter((m) => m.mortalityDate >= startDate && m.mortalityDate <= endDate)
        : batchMortality;
      const periodFemaleDeaths = periodMort.reduce((acc, m) => acc + m.femalesCount, 0);
      const periodMaleDeaths = periodMort.reduce((acc, m) => acc + m.malesCount, 0);

      // Eggs
      const batchEggs = periodEggs.filter((e) => e.batchId === batch.id);
      const hatchingEggs = batchEggs.reduce((acc, e) => acc + e.hatchingEggs, 0);
      const commercialEggs = batchEggs.reduce((acc, e) => acc + e.commercialEggs, 0);
      const rejectEggs = batchEggs.reduce((acc, e) => acc + e.rejectEggs, 0);

      // Feed (strictly isolated)
      const batchFeed = periodFeed.filter((f) => f.batchId === batch.id);
      let bagsScaled = 0;
      let kgScaled = 0;
      for (const f of batchFeed) {
        const val = Math.round(Number(f.quantity) * 100);
        if (f.unit === 'bags') bagsScaled += val;
        else kgScaled += val;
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
        currentLiveFemales: Math.max(0, batch.initialFemales - cumulativeFemaleDeaths),
        currentLiveMales: Math.max(0, batch.initialMales - cumulativeMaleDeaths),
        periodFemaleDeaths,
        periodMaleDeaths,
        cumulativeFemaleDeaths,
        cumulativeMaleDeaths,
        hatchingEggs,
        commercialEggs,
        rejectEggs,
        feedBags: Number((bagsScaled / 100).toFixed(2)),
        feedKg: Number((kgScaled / 100).toFixed(2)),
      };
    });

    // Keep unused lt import happy? Let's remove unused lt if not used
    void lt;

    res.status(200).json({
      range,
      referenceDate,
      startDate,
      endDate,
      totalHouses: activeHousesList.length,
      activeBatchesCount: batches.length,
      attendance: attendanceSummary,
      batches,
    });
  } catch (err) {
    next(err);
  }
}
