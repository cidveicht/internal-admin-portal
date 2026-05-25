import 'dotenv/config';

/**
 * Centralised env loading. We fail closed on anything required. Early on we
 * had a staging deploy quietly running with a generated JWT secret because
 * the env file hadn't been mounted, and that was a bad couple of hours.
 */
function required(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function optional(name: string, fallback: string): string {
  const value = process.env[name];
  return value && value.trim() !== '' ? value : fallback;
}

export const config = {
  databaseUrl: required('DATABASE_URL'),
  port: parseInt(optional('PORT', '4000'), 10),
  jwt: {
    secret: required('JWT_SECRET'),
    expiresIn: optional('JWT_EXPIRES_IN', '12h'),
  },
  logLevel: optional('LOG_LEVEL', 'info'),
  isTest: process.env.NODE_ENV === 'test',
} as const;
