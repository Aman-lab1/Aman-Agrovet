import { and, asc, desc, eq } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.js';
import { attendanceRecords, employees, houses } from '../db/schema/index.js';
import { HttpError } from '../middleware/errorHandler.js';
import { writeAuditLog } from '../services/audit.service.js';

const VALID_STATUSES = ['present', 'half_day', 'absent', 'leave'] as const;
type AttendanceStatus = (typeof VALID_STATUSES)[number];

const STATUS_LABELS: Record<AttendanceStatus, string> = {
  present: 'Present',
  half_day: 'Half-Day',
  absent: 'Absent',
  leave: 'Leave',
};

function isValidStatus(value: unknown): value is AttendanceStatus {
  return typeof value === 'string' && VALID_STATUSES.includes(value as AttendanceStatus);
}

/**
 * Returns active employees (strictly omitting monthlySalary) + existing attendance for a date.
 */
export async function getAttendanceRoster(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const recordDate =
      typeof req.query.date === 'string' && req.query.date.trim()
        ? req.query.date.trim()
        : new Date().toISOString().slice(0, 10);
    const houseId = req.query.houseId ? Number(req.query.houseId) : null;

    const empConditions = [eq(employees.status, 'active')];
    if (houseId && Number.isInteger(houseId) && houseId > 0) {
      empConditions.push(eq(employees.assignedHouseId, houseId));
    }

    const activeStaff = await db
      .select({
        id: employees.id,
        employeeCode: employees.employeeCode,
        fullName: employees.fullName,
        designation: employees.designation,
        assignedHouseId: employees.assignedHouseId,
        assignedHouseName: houses.houseName,
      })
      .from(employees)
      .leftJoin(houses, eq(employees.assignedHouseId, houses.id))
      .where(and(...empConditions))
      .orderBy(asc(employees.employeeCode), asc(employees.id));

    const existingRecords = await db
      .select({
        id: attendanceRecords.id,
        employeeId: attendanceRecords.employeeId,
        houseId: attendanceRecords.houseId,
        recordDate: attendanceRecords.recordDate,
        status: attendanceRecords.status,
        notes: attendanceRecords.notes,
        version: attendanceRecords.version,
        updatedAt: attendanceRecords.updatedAt,
      })
      .from(attendanceRecords)
      .where(eq(attendanceRecords.recordDate, recordDate));

    const byEmployeeId = new Map(existingRecords.map((r) => [r.employeeId, r]));

    const roster = activeStaff.map((emp) => ({
      ...emp,
      attendance: byEmployeeId.get(emp.id) ?? null,
    }));

    res.status(200).json({ recordDate, roster });
  } catch (err) {
    next(err);
  }
}

export async function listAttendanceRecords(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const recordDate =
      typeof req.query.date === 'string' && req.query.date.trim() ? req.query.date.trim() : null;
    const houseId = req.query.houseId ? Number(req.query.houseId) : null;

    const conditions = [];
    if (recordDate) {
      conditions.push(eq(attendanceRecords.recordDate, recordDate));
    }
    if (houseId && Number.isInteger(houseId) && houseId > 0) {
      conditions.push(eq(attendanceRecords.houseId, houseId));
    }

    const rows = await db
      .select({
        id: attendanceRecords.id,
        employeeId: attendanceRecords.employeeId,
        employeeCode: employees.employeeCode,
        employeeName: employees.fullName,
        designation: employees.designation,
        houseId: attendanceRecords.houseId,
        houseName: houses.houseName,
        recordDate: attendanceRecords.recordDate,
        status: attendanceRecords.status,
        notes: attendanceRecords.notes,
        version: attendanceRecords.version,
        createdAt: attendanceRecords.createdAt,
        updatedAt: attendanceRecords.updatedAt,
      })
      .from(attendanceRecords)
      .innerJoin(employees, eq(attendanceRecords.employeeId, employees.id))
      .leftJoin(houses, eq(attendanceRecords.houseId, houses.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(attendanceRecords.recordDate), asc(employees.employeeCode));

    res.status(200).json({ records: rows });
  } catch (err) {
    next(err);
  }
}

export async function createAttendance(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = req.user!;
    const employeeId = Number(req.body?.employeeId);
    const rawHouseId = req.body?.houseId;
    const houseId =
      rawHouseId === null || rawHouseId === undefined || rawHouseId === ''
        ? null
        : Number(rawHouseId);
    const recordDate =
      typeof req.body?.recordDate === 'string' ? req.body.recordDate.trim() : '';
    const status = req.body?.status;
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() || null : null;

    if (!Number.isInteger(employeeId) || employeeId <= 0) {
      throw new HttpError(400, 'Valid employee is required.');
    }
    if (!recordDate) {
      throw new HttpError(400, 'Attendance date is required.');
    }
    if (!isValidStatus(status)) {
      throw new HttpError(400, 'Status must be present, half_day, absent, or leave.');
    }

    const created = await db.transaction(async (tx) => {
      const [emp] = await tx
        .select({ id: employees.id, fullName: employees.fullName, status: employees.status })
        .from(employees)
        .where(eq(employees.id, employeeId))
        .limit(1);

      if (!emp) {
        throw new HttpError(404, 'Employee not found.');
      }

      const [row] = await tx
        .insert(attendanceRecords)
        .values({
          employeeId,
          houseId,
          recordDate,
          status,
          notes,
          createdBy: actor.id,
          updatedBy: actor.id,
          version: 1,
        })
        .returning();

      await writeAuditLog(tx, {
        actor,
        action: 'CREATE',
        entityType: 'attendance',
        entityId: row.id,
        summaryText: `${actor.fullName} marked ${emp.fullName} as ${STATUS_LABELS[status]} (${recordDate})`,
        previousValues: null,
        updatedValues: {
          employee: emp.fullName,
          date: recordDate,
          status: STATUS_LABELS[status],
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

export async function updateAttendance(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = req.user!;
    const id = Number(req.params.id);
    const version = Number(req.body?.version);
    const status = req.body?.status;
    const rawHouseId = req.body?.houseId;
    const houseId =
      rawHouseId === null || rawHouseId === undefined || rawHouseId === ''
        ? null
        : Number(rawHouseId);
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() || null : null;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid attendance record ID.');
    }
    if (!Number.isInteger(version) || version < 1) {
      throw new HttpError(400, 'Valid record version is required.');
    }
    if (!isValidStatus(status)) {
      throw new HttpError(400, 'Valid attendance status is required.');
    }
    if (!reason) {
      throw new HttpError(400, 'Correction reason is required when editing attendance.');
    }

    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(attendanceRecords)
        .where(eq(attendanceRecords.id, id))
        .limit(1);
      if (!existing) {
        throw new HttpError(404, 'Attendance record not found.');
      }

      const [emp] = await tx
        .select({ fullName: employees.fullName })
        .from(employees)
        .where(eq(employees.id, existing.employeeId))
        .limit(1);

      const [row] = await tx
        .update(attendanceRecords)
        .set({
          status,
          houseId,
          notes,
          updatedBy: actor.id,
          version: existing.version + 1,
          updatedAt: new Date(),
        })
        .where(and(eq(attendanceRecords.id, id), eq(attendanceRecords.version, version)))
        .returning();

      if (!row) {
        throw new HttpError(
          409,
          'Attendance record was modified by another user. Refresh and try again.',
        );
      }

      await writeAuditLog(tx, {
        actor,
        action: 'UPDATE',
        entityType: 'attendance',
        entityId: row.id,
        summaryText: `${actor.fullName} updated attendance for ${emp?.fullName ?? 'Employee'} (${existing.recordDate}): ${STATUS_LABELS[existing.status]} → ${STATUS_LABELS[status]}`,
        previousValues: {
          status: STATUS_LABELS[existing.status],
          notes: existing.notes,
        },
        updatedValues: {
          status: STATUS_LABELS[status],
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
