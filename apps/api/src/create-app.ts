import { NestFactory } from '@nestjs/core';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import express from 'express';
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
 * Dipakai oleh server lokal (main.ts) dan entry serverless Vercel (api/[...all].ts).
 */
export async function createApp(): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule, { bodyParser: false });

  // Di Vercel, body request sudah diparsing runtime (@vercel/node) sebelum
  // sampai ke handler; memasang parser lagi akan menimpa body terparsing
  // dengan objek kosong karena stream sudah habis.
  if (!process.env.VERCEL) {
    app.use(express.json({ limit: BODY_LIMIT }));
    app.use(express.urlencoded({ extended: true, limit: BODY_LIMIT }));
  }

  app.use(helmet());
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
