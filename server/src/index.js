// Local only: settings (e.g. GEMINI_API_KEY) can live in server/.env, which git ignores. On Vercel they're env vars.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const envFile = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
const { config } = await import('./config.js');
const { openStore } = await import('./db/store.js');
const { seedIfEmpty } = await import('./db/seed.js');
const { createApp } = await import('./app.js');

const store = await openStore();
if (config.seedDemoData) await seedIfEmpty(store);

createApp(store).listen(config.port, '0.0.0.0', () =>
  console.log(`i server on http://localhost:${config.port} (store: ${store.kind()})`),
);
