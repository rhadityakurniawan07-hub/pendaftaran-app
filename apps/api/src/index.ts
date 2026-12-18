import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { createApp } from './create-app.js';

/**
 * Entry deploy Vercel: Vercel mendeteksi Express di `src/index.ts` dan
 * menjalankan seluruh aplikasi Nest sebagai satu Function.
 * Server lokal tetap memakai `main.ts` (listen ke port).
 *
 * Inisialisasi Nest sengaja lazy (tanpa top-level await) karena Vercel
 * memuat modul ini dengan require(); ESM bertop-level await ditolak
 * (ERR_REQUIRE_ESM).
 */
const server: Express = express();

let ready: Promise<void> | null = null;
server.use((_req: Request, res: Response, next: NextFunction) => {
  ready ??= (async () => {
    const app = await createApp(server);
    await app.init();
  })();
  ready.then(() => next()).catch((err: unknown) => {
    console.error('[bootstrap] gagal inisialisasi:', err);
    res.status(500).json({ error: 'Gagal menginisialisasi server' });
  });
});

export default server;
