import express, { type Express } from 'express';
import { createApp } from './create-app.js';

/**
 * Entry deploy Vercel: Vercel mendeteksi Express di `src/index.ts` dan
 * menjalankan seluruh aplikasi Nest sebagai satu Function.
 * Server lokal tetap memakai `main.ts` (listen ke port).
 */
const server: Express = express();
const app = await createApp(server);
await app.init();

export default server;
