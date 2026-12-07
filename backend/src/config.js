import 'dotenv/config';
const need = (k) => { const v = process.env[k]; if (!v) throw new Error(`Missing env ${k}`); return v; };
export const config = {
  port: Number(process.env.PORT) || 4000,
  prod: process.env.NODE_ENV === 'production',
  databaseUrl: need('DATABASE_URL'),
  supabaseUrl: need('SUPABASE_URL'),
  serviceKey: need('SUPABASE_SERVICE_ROLE_KEY'),
  jwtSecret: need('JWT_SECRET'),
  origin: need('FRONTEND_ORIGIN'),
  sameSite: process.env.COOKIE_SAMESITE || 'strict',
};
if (config.jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
