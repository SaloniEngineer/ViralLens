import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/virallens'),
  VECTOR_SEARCH_MODE: z.enum(['auto', 'atlas', 'local']).default('auto'),
  VECTOR_INDEX_NAME: z.string().default('chunk_vector_index'),
  JWT_SECRET: z.string().min(16).optional(),
  JWT_EXPIRES_IN: z.string().default('7d'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_CHAT_MODEL: z.string().default('gemini-2.5-flash'),
  GEMINI_EMBEDDING_MODEL: z.string().default('gemini-embedding-001'),
  EMBEDDING_DIMENSIONS: z.coerce.number().int().min(128).max(3072).default(768),
  UPLOAD_DIR: z.string().default('./storage/uploads'),
  MAX_FILE_SIZE_MB: z.coerce.number().min(1).max(100).default(25),
  MAX_PDF_PAGES: z.coerce.number().int().min(1).max(1000).default(250),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const data = parsed.data;

if (data.NODE_ENV === 'production' && !data.JWT_SECRET) {
  console.error('JWT_SECRET must be set in production.');
  process.exit(1);
}

const resolvedJwtSecret =
  data.JWT_SECRET || 'dev-only-insecure-secret-change-before-production';

if (!data.JWT_SECRET && data.NODE_ENV !== 'test') {
  console.warn(
    '[WARN] JWT_SECRET not set; using development fallback secret. Set JWT_SECRET in .env for security.'
  );
}

export const env = {
  ...data,
  JWT_SECRET: resolvedJwtSecret,
  MAX_FILE_SIZE_BYTES: data.MAX_FILE_SIZE_MB * 1024 * 1024,
  RESOLVED_UPLOAD_DIR: path.resolve(process.cwd(), data.UPLOAD_DIR),
};
