import { INestApplication, UnprocessableEntityException, ValidationPipe } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { PasswordHasher } from '@nestjs/authentication';
import { ThrottlerGuard } from '@nestjs/throttler';
import cookieParser from 'cookie-parser';
import type { App } from 'supertest/types.js';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

/** FEATURES C6 — /ai/kitchen with AI_ENABLED=false (vitest e2e env): the
 * deterministic fallback must answer with ranked results and no model calls. */
describe('AI Kitchen Assistant (e2e)', () => {
  let app: INestApplication<App>;
  let token = '';
  let fixtureId = '';

  const creds = {
    name: 'AI Tester',
    username: `e2e_ai_${Date.now()}`,
    email: '',
    password: 'passw0rd123',
  };
  creds.email = `${creds.username}@example.com`;

  const auth = () => ({ Authorization: `Bearer ${token}` });

  function steps() {
    return [{ text: 'Mix everything together.' }, { text: 'Cook until done.' }];
  }

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .overrideProvider(PasswordHasher)
      .useValue(new PasswordHasher({ logN: 10 }))
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        exceptionFactory: (errors) =>
          new UnprocessableEntityException(errors.flatMap((e) => Object.values(e.constraints ?? {}))),
      }),
    );
    await app.init();

    const catalog = await request(app.getHttpServer()).get('/api/v1/catalog').expect(200);
    const categoryId = catalog.body.categories[0].id;
    const cuisineId = catalog.body.cuisines.find((c: { slug: string }) => c.slug === 'indian').id;

    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(creds)
      .expect(201);
    token = reg.body.accessToken;

    const created = await request(app.getHttpServer())
      .post('/api/v1/recipes')
      .set(auth())
      .send({
        title: 'E2E AI Pantry Base',
        description: 'Exactly potato and onion — a full match for the pantry query.',
        prepTimeMin: 10,
        cookTimeMin: 10,
        servings: 2,
        categoryId,
        cuisineId,
        ingredients: [
          { name: 'Potato', quantity: 2, unit: 'piece' },
          { name: 'Onion', quantity: 1, unit: 'piece' },
        ],
        instructions: steps(),
      })
      .expect(201);
    fixtureId = created.body.id;
  });

  afterAll(async () => {
    const prisma = app.get(PrismaService);
    const user = await prisma.user.findUnique({
      where: { username: creds.username },
      select: { id: true },
    });
    if (user) {
      await prisma.recipe.deleteMany({ where: { userId: user.id } });
      await prisma.user.deleteMany({ where: { id: user.id } });
    }
    await app?.close();
  });

  it('answers with the deterministic fallback and ranked results', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/ai/kitchen')
      .send({ text: 'potato, onion' })
      .expect(201);

    expect(res.body.aiAssisted).toBe(false);
    expect(res.body.parsed).toBeNull();
    expect(res.body.matchMode).toBe('complete');
    expect(res.body.tip).toBeUndefined();
    expect(Array.isArray(res.body.results)).toBe(true);

    const fixture = res.body.results.find(
      (r: { recipe: { id: string } }) => r.recipe.id === fixtureId,
    );
    expect(fixture).toBeDefined();
    expect(fixture.match.percent).toBe(100);
    expect(fixture.match.missing).toEqual([]);
    expect(fixture.totalTimeMin).toBe(20);
    expect(typeof fixture.score).toBe('number');
    expect(fixture.score).toBeGreaterThan(0);
    expect(fixture.score).toBeLessThanOrEqual(1);

    // results arrive best-first: scores never increase down the list
    const scores = res.body.results.map((r: { score: number }) => r.score);
    expect([...scores].sort((a: number, b: number) => b - a)).toEqual(scores);
  });

  it('honours the maxTimeMin filter', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/ai/kitchen')
      .send({ text: 'potato, onion', maxTimeMin: 10 })
      .expect(201);

    expect(res.body.aiAssisted).toBe(false);
    for (const r of res.body.results) {
      expect(r.totalTimeMin).toBeLessThanOrEqual(10);
    }
    // the fixture cooks for 20 minutes — filtered out
    expect(
      res.body.results.some((r: { recipe: { id: string } }) => r.recipe.id === fixtureId),
    ).toBe(false);
  });

  it('answers gibberish with an empty result list', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/ai/kitchen')
      .send({ text: 'qwertyuiopasdfgh' })
      .expect(201);

    expect(res.body).toMatchObject({
      aiAssisted: false,
      parsed: null,
      matchMode: 'complete',
      results: [],
    });
  });

  it('rejects a missing or empty text with 422', async () => {
    await request(app.getHttpServer()).post('/api/v1/ai/kitchen').send({}).expect(422);
    await request(app.getHttpServer())
      .post('/api/v1/ai/kitchen')
      .send({ text: '' })
      .expect(422);
  });

  it('rejects unknown body keys with 422', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/ai/kitchen')
      .send({ text: 'potato', colour: 'red' })
      .expect(422);
  });
});
