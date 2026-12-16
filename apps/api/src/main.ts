import { Logger } from '@nestjs/common';
import { createApp, resolveAllowedOrigins } from './create-app.js';

const isProd = process.env.NODE_ENV === 'production';

async function bootstrap() {
  const app = await createApp();
  const logger = new Logger('Bootstrap');

  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port, '0.0.0.0');
  logger.log(`API berjalan di http://localhost:${port} (${isProd ? 'production' : 'development'})`);
  logger.log(`CORS origin diizinkan: ${resolveAllowedOrigins().join(', ')}`);
}
await bootstrap();
