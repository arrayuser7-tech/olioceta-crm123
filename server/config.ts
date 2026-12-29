import crypto from 'crypto';
import { isCloudflareRuntime } from './runtime';

let cachedDevJwtSecret: string | null = null;
let makeWebhookUrlOverride: string | undefined;

function getNodeEnv(): string {
  return process.env.NODE_ENV || (isCloudflareRuntime() ? 'production' : 'development');
}

function getJwtSecret(): string {
  const envSecret = process.env.JWT_SECRET?.trim();
  if (envSecret) return envSecret;

  if (getNodeEnv() === 'production' || isCloudflareRuntime()) {
    throw new Error('JWT_SECRET environment variable is required in production.');
  }

  if (!cachedDevJwtSecret) {
    cachedDevJwtSecret = crypto.randomBytes(32).toString('hex');
  }
  return cachedDevJwtSecret;
}

export const config = {
  get port(): number {
    const nodeEnv = getNodeEnv();
    const resolvedPort =
      process.env.APP_PORT ||
      (nodeEnv === 'production'
        ? process.env.PORT || '3000'
        : process.env.PORT && process.env.PORT !== '8080'
          ? process.env.PORT
          : '3000');
    return parseInt(resolvedPort, 10) || 3000;
  },
  get supabaseUrl(): string {
    return process.env.SUPABASE_URL || '';
  },
  get supabaseAnonKey(): string {
    return process.env.SUPABASE_ANON_KEY || '';
  },
  get supabaseServiceKey(): string {
    return process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || '';
  },
  get jwtSecret(): string {
    return getJwtSecret();
  },
  get corsOrigin(): string {
    return process.env.CORS_ORIGIN || '*';
  },
  get makeWebhookUrl(): string {
    return makeWebhookUrlOverride !== undefined
      ? makeWebhookUrlOverride
      : process.env.MAKE_WEBHOOK_URL || '';
  },
  set makeWebhookUrl(value: string) {
    makeWebhookUrlOverride = value;
  },
  get nodeEnv(): string {
    return getNodeEnv();
  },
};
