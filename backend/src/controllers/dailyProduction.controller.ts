import { and, eq, lt, sql } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.js';
import {
  eggProductionRecords,
  feedConsumptionRecords,
  flockBatches,
  houses,
  mortalityRecords,
} from '../db/schema/index.js';
import { HttpError } from '../middleware/errorHandler.js';
import { writeAuditLog } from '../services/audit.service.js';
import {
  assertActiveBatch,
  assertIsoDate,
  assertManagerHouseAccess,
  assertManagerTodayOnly,
  assertNotFutureDate,
  assertOnOrAfterHousingDate,
  assertSafeDecimalKg,
  assertSafeInt,
  sanitizeOptionalText,
} from '../utils/validation.js';

function computeGramsPerBird(feedGivenKg: number, openingLiveBirds: number): number {
  if (openingLiveBirds <= 0) return 0;
  return Number(((feedGivenKg * 1000) / openingLiveBirds).toFixed(2));
}

/**
 * Atomic Daily Production endpoint: saves Mortality/Culls + 5-Category Eggs +
 * Female Feed (kg) + Male Feed (kg) inside ONE database transaction with
 * duplicate-entry protection for (batchId, entryDate).
 */
export async function createDailyProduction(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = req.user!;
    const batchId = Number(req.body?.batchId);
    const entryDate = assertIsoDate(req.body?.entryDate, 'Entry date');
    assertManagerTodayOnly(actor.role, entryDate);
    assertNotFutureDate(entryDate, 'Entry date');
    const allowDuplicate = Boolean(req.body?.allowDuplicate);
    const notes = sanitizeOptionalText(req.body?.notes, 'notes', 1000);

    if (!Number.isInteger(batchId) || batchId <= 0) {
      throw new HttpError(400, 'Valid flock batch is required.');
    }
    if (req.body?.houseId !== undefined && req.body?.houseId !== null && req.body?.houseId !== '') {
      assertManagerHouseAccess(actor, Number(req.body.houseId));
    }

    // Parse optional Depletion section
    const rawDepletion = req.body?.depletion as Record<string, unknown> | undefined;
    const femaleMortality = rawDepletion
      ? assertSafeInt(rawDepletion.femaleMortality, 'femaleMortality', {
          min: 0,
          max: 1_000_000,
          defaultValue: 0,
        })
      : 0;
    const femaleCulls = rawDepletion
      ? assertSafeInt(rawDepletion.femaleCulls, 'femaleCulls', {
          min: 0,
          max: 1_000_000,
          defaultValue: 0,
        })
      : 0;
    const maleMortality = rawDepletion
      ? assertSafeInt(rawDepletion.maleMortality, 'maleMortality', {
          min: 0,
          max: 1_000_000,
          defaultValue: 0,
        })
      : 0;
    const maleCulls = rawDepletion
      ? assertSafeInt(rawDepletion.maleCulls, 'maleCulls', {
          min: 0,
          max: 1_000_000,
          defaultValue: 0,
        })
      : 0;
    const reasonCategory =
      sanitizeOptionalText(rawDepletion?.reasonCategory, 'reasonCategory', 80) ?? 'Daily Log';
    const hasDepletion = femaleMortality + femaleCulls + maleMortality + maleCulls > 0;

    // Parse optional Eggs section (only saved if explicitly provided)
    const rawEggs = req.body?.eggs as Record<string, unknown> | undefined | null;
    const hasEggs = Boolean(rawEggs && typeof rawEggs === 'object');
    const parsedEggs = hasEggs
      ? (() => {
          const hatchingEggs = assertSafeInt(rawEggs?.hatchingEggs, 'hatchingEggs', {
            min: 0,
            max: 10_000_000,
            defaultValue: 0,
          });
          const commercialEggs = assertSafeInt(rawEggs?.commercialEggs, 'commercialEggs', {
            min: 0,
            max: 10_000_000,
            defaultValue: 0,
          });
          const jumboEggs = assertSafeInt(rawEggs?.jumboEggs, 'jumboEggs', {
            min: 0,
            max: 10_000_000,
            defaultValue: 0,
          });
          const crackEggs = assertSafeInt(rawEggs?.crackEggs, 'crackEggs', {
            min: 0,
            max: 10_000_000,
            defaultValue: 0,
          });
          const kachaEggs = assertSafeInt(rawEggs?.kachaEggs, 'kachaEggs', {
            min: 0,
            max: 10_000_000,
            defaultValue: 0,
          });
          const commercialDisplay = commercialEggs + jumboEggs;
          const rejectTotal = crackEggs + kachaEggs;
          const totalEggs = hatchingEggs + commercialDisplay + rejectTotal;
          return {
            hatchingEggs,
            commercialEggs,
            jumboEggs,
            crackEggs,
            kachaEggs,
            commercialDisplay,
            rejectTotal,
            totalEggs,
          };
        })()
      : null;

    // Parse optional Feed section (kg by sex)
    const rawFeed = req.body?.feed as Record<string, unknown> | undefined;
    const hasFemaleFeed =
      rawFeed?.femaleKg !== undefined &&
      rawFeed?.femaleKg !== null &&
      rawFeed?.femaleKg !== '' &&
      Number(rawFeed.femaleKg) > 0;
    const hasMaleFeed =
      rawFeed?.maleKg !== undefined &&
      rawFeed?.maleKg !== null &&
      rawFeed?.maleKg !== '' &&
      Number(rawFeed.maleKg) > 0;

    const femaleFeedKg = hasFemaleFeed
      ? assertSafeDecimalKg(rawFeed?.femaleKg, 'Female feed (kg)')
      : null;
    const maleFeedKg = hasMaleFeed
      ? assertSafeDecimalKg(rawFeed?.maleKg, 'Male feed (kg)')
      : null;

    if (!hasDepletion && !hasEggs && !hasFemaleFeed && !hasMaleFeed) {
      throw new HttpError(
        400,
        'Enter at least one Mortality/Cull, Egg, or Feed value before saving.',
      );
    }

    const result = await db.transaction(async (tx) => {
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
      assertOnOrAfterHousingDate(entryDate, batch.placementDate, 'Entry date');

      // Duplicate-entry guard for (batchId, entryDate)
      if (!allowDuplicate) {
        const conflictingSections: string[] = [];

        if (hasEggs) {
          const [existingEgg] = await tx
            .select({ id: eggProductionRecords.id })
            .from(eggProductionRecords)
            .where(
              and(
                eq(eggProductionRecords.batchId, batch.id),
                eq(eggProductionRecords.collectionDate, entryDate),
                eq(eggProductionRecords.isDeleted, false),
              ),
            )
            .limit(1);
          if (existingEgg) conflictingSections.push('Eggs');
        }

        if (hasDepletion) {
          const [existingMort] = await tx
            .select({ id: mortalityRecords.id })
            .from(mortalityRecords)
            .where(
              and(
                eq(mortalityRecords.batchId, batch.id),
                eq(mortalityRecords.mortalityDate, entryDate),
              ),
            )
            .limit(1);
          if (existingMort) conflictingSections.push('Mortality/Culls');
        }

        if (hasFemaleFeed) {
          const [existingFFeed] = await tx
            .select({ id: feedConsumptionRecords.id })
            .from(feedConsumptionRecords)
            .where(
              and(
                eq(feedConsumptionRecords.batchId, batch.id),
                eq(feedConsumptionRecords.feedDate, entryDate),
                eq(feedConsumptionRecords.birdSex, 'female'),
              ),
            )
            .limit(1);
          if (existingFFeed) conflictingSections.push('Female Feed');
        }

        if (hasMaleFeed) {
          const [existingMFeed] = await tx
            .select({ id: feedConsumptionRecords.id })
            .from(feedConsumptionRecords)
            .where(
              and(
                eq(feedConsumptionRecords.batchId, batch.id),
                eq(feedConsumptionRecords.feedDate, entryDate),
                eq(feedConsumptionRecords.birdSex, 'male'),
              ),
            )
            .limit(1);
          if (existingMFeed) conflictingSections.push('Male Feed');
        }

        if (conflictingSections.length > 0) {
          throw new HttpError(
            409,
            `Daily production already logged for ${batch.houseName} on ${entryDate} (${conflictingSections.join(', ')}).`,
          );
        }
      }

      // 1. Depletion (Mortality & Culls)
      let savedMortality = null;
      if (hasDepletion) {
        const [totals] = await tx
          .select({
            totalFemaleDepletion: sql<number>`COALESCE(SUM(${mortalityRecords.femalesCount} + ${mortalityRecords.femaleCulls}), 0)::int`,
            totalMaleDepletion: sql<number>`COALESCE(SUM(${mortalityRecords.malesCount} + ${mortalityRecords.maleCulls}), 0)::int`,
          })
          .from(mortalityRecords)
          .where(eq(mortalityRecords.batchId, batch.id));

        const nextFemaleDepletion =
          Number(totals?.totalFemaleDepletion ?? 0) + femaleMortality + femaleCulls;
        const nextMaleDepletion =
          Number(totals?.totalMaleDepletion ?? 0) + maleMortality + maleCulls;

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

        const [mortRow] = await tx
          .insert(mortalityRecords)
          .values({
            houseId: batch.houseId,
            batchId: batch.id,
            mortalityDate: entryDate,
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
          entityId: mortRow.id,
          summaryText: `${actor.fullName} logged Mortality & Culls (${entryDate}) for ${batch.houseName} · ${batch.batchCode}: F Mort ${femaleMortality}, F Cull ${femaleCulls}, M Mort ${maleMortality}, M Cull ${maleCulls} (${reasonCategory})`,
          previousValues: null,
          updatedValues: {
            house: batch.houseName,
            batch: batch.batchCode,
            date: entryDate,
            femaleMortality,
            femaleCulls,
            maleMortality,
            maleCulls,
            reasonCategory,
          },
        });

        savedMortality = mortRow;
      }

      // 2. Egg Production (5 Categories)
      let savedEggs = null;
      if (parsedEggs) {
        const [eggRow] = await tx
          .insert(eggProductionRecords)
          .values({
            houseId: batch.houseId,
            batchId: batch.id,
            collectionDate: entryDate,
            hatchingEggs: parsedEggs.hatchingEggs,
            commercialEggs: parsedEggs.commercialEggs,
            jumboEggs: parsedEggs.jumboEggs,
            crackEggs: parsedEggs.crackEggs,
            kachaEggs: parsedEggs.kachaEggs,
            rejectEggs: parsedEggs.rejectTotal,
            notes,
            isDeleted: false,
            createdBy: actor.id,
            updatedBy: actor.id,
            version: 1,
          })
          .returning();

        await writeAuditLog(tx, {
          actor,
          action: 'CREATE',
          entityType: 'egg_production',
          entityId: eggRow.id,
          summaryText: `${actor.fullName} logged Egg Production (${entryDate}) for ${batch.houseName} · ${batch.batchCode}: ${parsedEggs.hatchingEggs} HE, ${parsedEggs.commercialEggs} Comm, ${parsedEggs.jumboEggs} Jumbo, ${parsedEggs.crackEggs} Crack, ${parsedEggs.kachaEggs} Kacha (Total ${parsedEggs.totalEggs})`,
          previousValues: null,
          updatedValues: {
            house: batch.houseName,
            batch: batch.batchCode,
            date: entryDate,
            hatchingEggs: parsedEggs.hatchingEggs,
            commercialEggs: parsedEggs.commercialEggs,
            jumboEggs: parsedEggs.jumboEggs,
            crackEggs: parsedEggs.crackEggs,
            kachaEggs: parsedEggs.kachaEggs,
            commercialDisplay: parsedEggs.commercialDisplay,
            rejectTotal: parsedEggs.rejectTotal,
            totalEggs: parsedEggs.totalEggs,
          },
        });

        savedEggs = {
          ...eggRow,
          commercialDisplay: parsedEggs.commercialDisplay,
          rejectTotal: parsedEggs.rejectTotal,
          totalEggs: parsedEggs.totalEggs,
        };
      }

      // 3. Feed Consumption (Female & Male kg)
      let savedFemaleFeed = null;
      let savedMaleFeed = null;

      if (femaleFeedKg || maleFeedKg) {
        const [prior] = await tx
          .select({
            femaleDepletion: sql<number>`COALESCE(SUM(${mortalityRecords.femalesCount} + ${mortalityRecords.femaleCulls}), 0)::int`,
            maleDepletion: sql<number>`COALESCE(SUM(${mortalityRecords.malesCount} + ${mortalityRecords.maleCulls}), 0)::int`,
          })
          .from(mortalityRecords)
          .where(
            and(
              eq(mortalityRecords.batchId, batch.id),
              lt(mortalityRecords.mortalityDate, entryDate),
            ),
          );

        const openingLiveFemales = Math.max(
          0,
          batch.initialFemales - Number(prior?.femaleDepletion ?? 0),
        );
        const openingLiveMales = Math.max(
          0,
          batch.initialMales - Number(prior?.maleDepletion ?? 0),
        );

        if (femaleFeedKg) {
          const gramsPerBird = computeGramsPerBird(Number(femaleFeedKg), openingLiveFemales);
          const [row] = await tx
            .insert(feedConsumptionRecords)
            .values({
              houseId: batch.houseId,
              batchId: batch.id,
              feedDate: entryDate,
              birdSex: 'female',
              feedType: 'Female Breeder Feed',
              quantity: femaleFeedKg,
              quantityKg: femaleFeedKg,
              unit: 'kg',
              notes,
              createdBy: actor.id,
              updatedBy: actor.id,
              version: 1,
            })
            .returning();

          await writeAuditLog(tx, {
            actor,
            action: 'CREATE',
            entityType: 'feed_consumption',
            entityId: row.id,
            summaryText: `${actor.fullName} logged Feed Used (${entryDate}) for ${batch.houseName} · ${batch.batchCode} (Female): ${femaleFeedKg} kg (${gramsPerBird} g/bird)`,
            previousValues: null,
            updatedValues: {
              house: batch.houseName,
              batch: batch.batchCode,
              birdSex: 'Female',
              date: entryDate,
              feedType: 'Female Breeder Feed',
              quantityKg: femaleFeedKg,
              openingLiveBirds: openingLiveFemales,
              gramsPerBird,
            },
          });

          savedFemaleFeed = { ...row, openingLiveBirds: openingLiveFemales, gramsPerBird };
        }

        if (maleFeedKg) {
          const gramsPerBird = computeGramsPerBird(Number(maleFeedKg), openingLiveMales);
          const [row] = await tx
            .insert(feedConsumptionRecords)
            .values({
              houseId: batch.houseId,
              batchId: batch.id,
              feedDate: entryDate,
              birdSex: 'male',
              feedType: 'Male Breeder Feed',
              quantity: maleFeedKg,
              quantityKg: maleFeedKg,
              unit: 'kg',
              notes,
              createdBy: actor.id,
              updatedBy: actor.id,
              version: 1,
            })
            .returning();

          await writeAuditLog(tx, {
            actor,
            action: 'CREATE',
            entityType: 'feed_consumption',
            entityId: row.id,
            summaryText: `${actor.fullName} logged Feed Used (${entryDate}) for ${batch.houseName} · ${batch.batchCode} (Male): ${maleFeedKg} kg (${gramsPerBird} g/bird)`,
            previousValues: null,
            updatedValues: {
              house: batch.houseName,
              batch: batch.batchCode,
              birdSex: 'Male',
              date: entryDate,
              feedType: 'Male Breeder Feed',
              quantityKg: maleFeedKg,
              openingLiveBirds: openingLiveMales,
              gramsPerBird,
            },
          });

          savedMaleFeed = { ...row, openingLiveBirds: openingLiveMales, gramsPerBird };
        }
      }

      return {
        entryDate,
        batchId: batch.id,
        houseName: batch.houseName,
        batchCode: batch.batchCode,
        mortality: savedMortality,
        eggs: savedEggs,
        femaleFeed: savedFemaleFeed,
        maleFeed: savedMaleFeed,
      };
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}
