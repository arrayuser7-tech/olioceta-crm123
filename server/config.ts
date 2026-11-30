import dotenv from 'dotenv';
import crypto from 'crypto';

dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';
const resolvedPort =
  process.env.APP_PORT ||
  (nodeEnv === 'production'
    ? process.env.PORT || '3000'
    : process.env.PORT && process.env.PORT !== '8080'
      ? process.env.PORT
      : '3000');

export const config = {
  port: parseInt(resolvedPort, 10) || 3000,
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || '',
  jwtSecret: process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex'),
  corsOrigin: process.env.CORS_ORIGIN || '*',
  makeWebhookUrl: process.env.MAKE_WEBHOOK_URL || '',
  nodeEnv,
};
