import { HttpError } from '../middleware/errorHandler.js';
import { getTodayIsoDate } from './calculations.js';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function assertIsoDate(raw: unknown, fieldName: string): string {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value || !ISO_DATE_RE.test(value)) {
    throw new HttpError(400, `${fieldName} must be a valid YYYY-MM-DD date.`);
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, `${fieldName} is not a valid calendar date.`);
  }
  return value;
}

export function assertNotFutureDate(isoDate: string, fieldName: string): void {
  const todayIst = getTodayIsoDate();
  if (isoDate > todayIst) {
    throw new HttpError(
      400,
      `${fieldName} (${isoDate}) cannot be in the future (today is ${todayIst}).`,
    );
  }
}

export function assertOnOrAfterHousingDate(
  isoDate: string,
  housingDate: string,
  fieldName: string,
): void {
  if (isoDate < housingDate) {
    throw new HttpError(
      400,
      `${fieldName} (${isoDate}) cannot be before the batch housing date (${housingDate}).`,
    );
  }
}

export function assertActiveBatch(batch: { status: string; batchCode: string }): void {
  if (batch.status !== 'active') {
    throw new HttpError(
      400,
      `Batch ${batch.batchCode} is ${batch.status}. New entries can only be logged for active batches.`,
    );
  }
}

export function parseOptionalIsoDate(raw: unknown, fieldName: string): string | null {
  if (raw === undefined || raw === null || raw === '') return null;
  return assertIsoDate(raw, fieldName);
}

export function assertSafeInt(
  raw: unknown,
  fieldName: string,
  options: { min?: number; max?: number; defaultValue?: number } = {},
): number {
  const { min = 0, max = 10_000_000, defaultValue } = options;
  if (raw === undefined || raw === null || raw === '') {
    if (defaultValue !== undefined) return defaultValue;
    throw new HttpError(400, `${fieldName} is required.`);
  }
  const num = Number(raw);
  if (!Number.isInteger(num) || num < min || num > max) {
    throw new HttpError(
      400,
      `${fieldName} must be a whole number between ${min} and ${max.toLocaleString()}.`,
    );
  }
  return num;
}

export function assertSafeDecimalKg(
  raw: unknown,
  fieldName = 'Feed quantity (kg)',
  max = 1_000_000,
): string {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || num <= 0 || num > max) {
    throw new HttpError(
      400,
      `${fieldName} must be greater than 0 and at most ${max.toLocaleString()} kg.`,
    );
  }
  return num.toFixed(2);
}

export function sanitizeOptionalText(
  raw: unknown,
  fieldName: string,
  maxLength = 500,
): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') {
    throw new HttpError(400, `${fieldName} must be a text string.`);
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > maxLength) {
    throw new HttpError(400, `${fieldName} cannot exceed ${maxLength} characters.`);
  }
  return trimmed;
}
