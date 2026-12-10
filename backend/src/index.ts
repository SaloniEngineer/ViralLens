import { createApp } from './app.js';
import { connectDatabase } from './config/db.js';
import { env } from './config/env.js';

async function bootstrap() {
  await connectDatabase();
  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`[API] ViralLens backend listening on http://localhost:${env.PORT}`);
    console.log(`[API] Vector search mode: ${env.VECTOR_SEARCH_MODE}`);
    if (!env.GEMINI_API_KEY) {
      console.warn(
        '[WARN] GEMINI_API_KEY is not set. Uploads needing embeddings and Q&A will return 503 until configured.'
      );
    }
  });
}

bootstrap().catch((err) => {
  console.error('[FATAL] Failed to start backend:', err);
  process.exit(1);
});
