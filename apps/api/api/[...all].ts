import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../src/create-app.js';

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

let handlerPromise: Promise<Handler> | null = null;

async function getHandler(): Promise<Handler> {
  const app = await createApp();
  await app.init();
  return app.getHttpAdapter().getInstance() as Handler;
}

/**
 * Entry serverless Vercel. File catch-all `api/[...all].ts` menerima semua
 * path /api/* tanpa rewrite, sehingga URL asli tetap utuh untuk router Nest.
 * Bootstrap di-cache per instance supaya cold start hanya sekali.
 */
export default async function vercelHandler(req: IncomingMessage, res: ServerResponse) {
  handlerPromise ??= getHandler();
  const handler = await handlerPromise;
  handler(req, res);
}
