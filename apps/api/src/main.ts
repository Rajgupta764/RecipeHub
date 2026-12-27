import { resolve } from 'node:path';
import { UnprocessableEntityException, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { requestLogger } from './common/logging/request-logger.middleware.js';

function trustProxySetting(): boolean | number | string {
  const raw = process.env.TRUST_PROXY?.trim();
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (raw) {
    const hops = Number(raw);
    return Number.isFinite(hops) ? hops : raw;
  }
  return process.env.NODE_ENV === 'production' ? 1 : false;
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });

  app.setGlobalPrefix('api/v1');
  // Behind Render/Railway/Vercel proxies req.ip and rate limiting need the real
  // client address. Override with TRUST_PROXY if the platform differs.
  app.set('trust proxy', trustProxySetting());
  app.enableShutdownHooks();

  // cross-origin: the web app on :5173 loads avatar images from :3000.
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(requestLogger);
  app.use(cookieParser());
  // Runtime uploads first; committed seed covers remain available on ephemeral hosts.
  app.useStaticAssets(resolve(process.cwd(), 'uploads'), { prefix: '/uploads/' });
  app.useStaticAssets(resolve(process.cwd(), 'seed-assets'), { prefix: '/uploads/' });
  app.enableCors({
    origin: process.env.CORS_ORIGIN?.split(',').map((o) => o.trim()) ?? 'http://localhost:5173',
    credentials: true,
  });

  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      // FEATURES.md: validation failures answer 422, not 400.
      exceptionFactory: (errors) =>
        new UnprocessableEntityException(
          errors.flatMap((e) => Object.values(e.constraints ?? {})),
        ),
    }),
  );

  const swaggerEnabled =
    process.env.NODE_ENV !== 'production' || process.env.ENABLE_SWAGGER === 'true';
  if (swaggerEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('RecipeHub API')
      .setDescription('RecipeHub — Discover. Cook. Share. Repeat. REST API v1')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document, {
      customSiteTitle: 'RecipeHub API Docs',
    });
  }

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`RecipeHub API → http://localhost:${port}/api/v1 (docs: /api/docs)`);
}
void bootstrap();
