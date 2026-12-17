import { NestFactory } from '@nestjs/core';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ExpressAdapter } from '@nestjs/platform-express';
import helmet from 'helmet';
import express, { type Express } from 'express';
import { AppModule } from './app.module.js';
import { configureAppSecurity } from './bootstrap.js';

const BODY_LIMIT = '1mb';

export function resolveAllowedOrigins(): string[] {
  const raw = process.env.CORS_ALLOWED_ORIGINS;
  if (!raw) {
    // Tanpa konfigurasi eksplisit, izinkan hanya localhost dev.
    // Production WAJIB set CORS_ALLOWED_ORIGINS.
    return ['http://localhost:3000', 'http://127.0.0.1:3000'];
  }
  return raw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

/**
 * Inisialisasi aplikasi Nest lengkap dengan middleware keamanan.
 * Dipakai oleh server lokal (main.ts) dan entry Vercel (index.ts).
 * Bila `existingServer` diberikan, Nest memakai instance Express itu
 * (diperlukan agar Vercel bisa mengekspornya sebagai satu Function).
 */
export async function createApp(existingServer?: Express): Promise<INestApplication> {
  const app = existingServer
    ? await NestFactory.create(AppModule, new ExpressAdapter(existingServer), { bodyParser: false })
    : await NestFactory.create(AppModule, { bodyParser: false });

  // Body parser dipasang manual supaya limit eksplisit dan request oversized
  // benar-benar ditolak 413 (bukan sekadar dicatat di log).
  app.use(express.json({ limit: BODY_LIMIT }));
  app.use(express.urlencoded({ extended: true, limit: BODY_LIMIT }));

  // Type-check Vercel me-resolve helmet sebagai namespace CJS tanpa call
  // signature; saat runtime helmet tetap fungsi middleware biasa.
  app.use((helmet as unknown as () => any)());
  configureAppSecurity(app);
  app.enableCors({
    origin: resolveAllowedOrigins(),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    exposedHeaders: ['X-CSRF-Token'],
    maxAge: 600,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // Security header tambahan.
  app.use((_req: any, res: any, next: any) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  return app;
}
