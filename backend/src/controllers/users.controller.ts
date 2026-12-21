import { asc, eq } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.js';
import { employees, houses, users } from '../db/schema/index.js';
import { HttpError } from '../middleware/errorHandler.js';
import { writeAuditLog } from '../services/audit.service.js';
import { hashPasscode } from '../utils/passcode.js';

function parseOptionalHouseId(raw: unknown): number | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw === '') return null;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new HttpError(400, 'defaultHouseId must be a valid positive house ID or null.');
  }
  return parsed;
}

export async function listUsers(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rows = await db
      .select({
        id: users.id,
        username: users.username,
        fullName: users.fullName,
        role: users.role,
        defaultHouseId: users.defaultHouseId,
        defaultHouseName: houses.houseName,
        isActive: users.isActive,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .leftJoin(houses, eq(users.defaultHouseId, houses.id))
      .orderBy(asc(users.id));

    res.status(200).json({ users: rows });
  } catch (err) {
    next(err);
  }
}

export async function createUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = req.user!;
    const username =
      typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const role = req.body?.role === 'owner' ? 'owner' : req.body?.role === 'manager' ? 'manager' : null;
    const defaultHouseId = parseOptionalHouseId(req.body?.defaultHouseId) ?? null;
    const addToEmployeeRoster = Boolean(req.body?.addToEmployeeRoster);
    const designation =
      typeof req.body?.designation === 'string' && req.body.designation.trim()
        ? req.body.designation.trim()
        : 'Farm Supervisor';
    const rawSalary = req.body?.monthlySalary;
    const parsedSalary =
      rawSalary === undefined || rawSalary === null || rawSalary === ''
        ? 0
        : Number(rawSalary);

    if (!username || !fullName || !passcode || !role) {
      throw new HttpError(400, 'Username, full name, passcode, and valid role are required.');
    }
    if (passcode.length < 4) {
      throw new HttpError(400, 'Passcode must be at least 4 characters.');
    }
    if (addToEmployeeRoster && (!Number.isFinite(parsedSalary) || parsedSalary < 0)) {
      throw new HttpError(400, 'Monthly salary must be a valid non-negative number.');
    }

    const passcodeHash = hashPasscode(passcode);

    const created = await db.transaction(async (tx) => {
      if (defaultHouseId !== null) {
        const [house] = await tx
          .select({ id: houses.id })
          .from(houses)
          .where(eq(houses.id, defaultHouseId))
          .limit(1);
        if (!house) {
          throw new HttpError(404, 'Selected default house not found.');
        }
      }

      const [row] = await tx
        .insert(users)
        .values({
          username,
          fullName,
          passcodeHash,
          role,
          defaultHouseId,
          isActive: true,
        })
        .returning({
          id: users.id,
          username: users.username,
          fullName: users.fullName,
          role: users.role,
          defaultHouseId: users.defaultHouseId,
          isActive: users.isActive,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
        });

      await writeAuditLog(tx, {
        actor,
        action: 'CREATE',
        entityType: 'user',
        entityId: row.id,
        summaryText: `${actor.fullName} created ${row.role} login "${row.username}"`,
        previousValues: null,
        updatedValues: {
          username: row.username,
          fullName: row.fullName,
          role: row.role,
          defaultHouseId: row.defaultHouseId,
          isActive: row.isActive,
        },
      });

      let linkedEmployee = null;
      if (addToEmployeeRoster) {
        const employeeCode = `EMP-U${row.id}`;
        const monthlySalary = parsedSalary.toFixed(2);
        const joiningDate = new Date().toISOString().slice(0, 10);

        const [empRow] = await tx
          .insert(employees)
          .values({
            employeeCode,
            fullName: row.fullName,
            phone: null,
            designation,
            assignedHouseId: null,
            userId: row.id,
            joiningDate,
            monthlySalary,
            status: 'active',
            version: 1,
          })
          .returning();

        await writeAuditLog(tx, {
          actor,
          action: 'CREATE',
          entityType: 'employee',
          entityId: empRow.id,
          summaryText: `${actor.fullName} auto-added ${empRow.fullName} (${empRow.employeeCode}) to Employee Roster`,
          previousValues: null,
          updatedValues: {
            employeeCode: empRow.employeeCode,
            fullName: empRow.fullName,
            designation: empRow.designation,
            monthlySalary: empRow.monthlySalary,
            userId: row.id,
          },
        });

        linkedEmployee = empRow;
      }

      return { user: row, employee: linkedEmployee };
    });

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function updateUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = req.user!;
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid user ID.');
    }

    const fullName =
      typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : undefined;
    const role =
      req.body?.role === 'owner' || req.body?.role === 'manager' ? req.body.role : undefined;
    const defaultHouseId = parseOptionalHouseId(req.body?.defaultHouseId);
    const isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : undefined;
    const newPasscode =
      typeof req.body?.passcode === 'string' && req.body.passcode.length > 0
        ? req.body.passcode
        : undefined;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() || null : null;

    if (id === actor.id && isActive === false) {
      throw new HttpError(400, 'You cannot deactivate your own active Business Owner account.');
    }
    if (newPasscode !== undefined && newPasscode.length < 4) {
      throw new HttpError(400, 'New passcode must be at least 4 characters.');
    }

    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(users).where(eq(users.id, id)).limit(1);
      if (!existing) {
        throw new HttpError(404, 'User not found.');
      }

      if (defaultHouseId !== undefined && defaultHouseId !== null) {
        const [house] = await tx
          .select({ id: houses.id })
          .from(houses)
          .where(eq(houses.id, defaultHouseId))
          .limit(1);
        if (!house) {
          throw new HttpError(404, 'Selected default house not found.');
        }
      }

      const [row] = await tx
        .update(users)
        .set({
          ...(fullName ? { fullName } : {}),
          ...(role ? { role } : {}),
          ...(defaultHouseId !== undefined ? { defaultHouseId } : {}),
          ...(isActive !== undefined ? { isActive } : {}),
          ...(newPasscode ? { passcodeHash: hashPasscode(newPasscode) } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, id))
        .returning({
          id: users.id,
          username: users.username,
          fullName: users.fullName,
          role: users.role,
          defaultHouseId: users.defaultHouseId,
          isActive: users.isActive,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
        });

      const action = isActive === false && existing.isActive ? 'DEACTIVATE' : 'UPDATE';

      await writeAuditLog(tx, {
        actor,
        action,
        entityType: 'user',
        entityId: row.id,
        summaryText: newPasscode
          ? `${actor.fullName} updated / reset passcode for user "${row.username}"`
          : `${actor.fullName} updated user "${row.username}"`,
        previousValues: {
          fullName: existing.fullName,
          role: existing.role,
          defaultHouseId: existing.defaultHouseId,
          isActive: existing.isActive,
        },
        updatedValues: {
          fullName: row.fullName,
          role: row.role,
          defaultHouseId: row.defaultHouseId,
          isActive: row.isActive,
          passcodeReset: Boolean(newPasscode),
        },
        reason,
      });

      return row;
    });

    res.status(200).json({ user: updated });
  } catch (err) {
    next(err);
  }
}
