import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load root .env if present, then backend/.env if present
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const DEV_FALLBACK_JWT_SECRET = 'dev-only-insecure-secret-change-in-env';
const nodeEnv = process.env.NODE_ENV || 'development';
const jwtSecret = process.env.JWT_SECRET || DEV_FALLBACK_JWT_SECRET;
const corsOriginRaw = process.env.CORS_ORIGIN || 'http://localhost:5173';

if (nodeEnv === 'production') {
  if (!process.env.JWT_SECRET || jwtSecret === DEV_FALLBACK_JWT_SECRET || jwtSecret.length < 32) {
    throw new Error(
      'FATAL: In production, JWT_SECRET must be set to a cryptographically strong secret of at least 32 characters.',
    );
  }
  if (corsOriginRaw.trim() === '*') {
    throw new Error('FATAL: Wildcard CORS_ORIGIN="*" is not allowed in production.');
  }
}

const corsOrigins = corsOriginRaw
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const databaseUrl =
  process.env.DATABASE_URL ||
  `postgresql://${process.env.SQL_USER || 'postgres'}:${process.env.SQL_PASSWORD || 'postgres'}@${process.env.SQL_HOST || '127.0.0.1'}:${process.env.SQL_PORT || '5432'}/${process.env.SQL_DB_NAME || 'aman_agrovet_v3'}`;

export const env = {
  PORT: Number(process.env.PORT || 4000),
  NODE_ENV: nodeEnv,
  CORS_ORIGIN: corsOriginRaw,
  CORS_ORIGINS: corsOrigins,
  DATABASE_URL: databaseUrl,
  JWT_SECRET: jwtSecret,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  INITIAL_OWNER_USERNAME: (process.env.INITIAL_OWNER_USERNAME || 'aman').trim().toLowerCase(),
  INITIAL_OWNER_NAME: (process.env.INITIAL_OWNER_NAME || 'Aman Rajpura').trim(),
  INITIAL_OWNER_PASSCODE: process.env.INITIAL_OWNER_PASSCODE || '',
} as const;
