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

interface MatchShape {
  matched: number;
  total: number;
  percent: number;
  missing: string[];
  matchedNames: string[];
}

describe('Search (e2e)', () => {
  let app: INestApplication<App>;
  let token = '';
  let categoryId = '';
  let cuisineIndianId = '';

  const creds = {
    name: 'Search Tester',
    username: `e2e_search_${Date.now()}`,
    email: '',
    password: 'passw0rd123',
  };
  creds.email = `${creds.username}@example.com`;

  // Fixtures created in beforeAll, removed in afterAll.
  let fullId = '';
  let partialId = '';
  let noneId = '';
  let staplesId = '';
  let nonVegId = '';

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
    categoryId = catalog.body.categories[0].id;
    cuisineIndianId = catalog.body.cuisines.find((c: { slug: string }) => c.slug === 'indian').id;

    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(creds)
      .expect(201);
    token = reg.body.accessToken;

    const create = (body: Record<string, unknown>) =>
      request(app.getHttpServer())
        .post('/api/v1/recipes')
        .set(auth())
        .send({ prepTimeMin: 10, cookTimeMin: 10, servings: 2, categoryId, cuisineId: cuisineIndianId, ...body })
        .expect(201);

    fullId = (
      await create({
        title: 'E2E Search Full',
        description: 'Has every kitchen ingredient.',
        ingredients: [
          { name: 'Potato', quantity: 1, unit: 'piece' },
          { name: 'Onion', quantity: 1, unit: 'piece' },
          { name: 'Tomato', quantity: 2, unit: 'piece' },
          { name: 'Rice', quantity: 1, unit: 'cup' },
        ],
        instructions: steps(),
      })
    ).body.id;

    partialId = (
      await create({
        title: 'E2E Search Partial',
        description: 'Two of three covered.',
        prepTimeMin: 5,
        cookTimeMin: 5,
        ingredients: [
          { name: 'Potato', quantity: 1, unit: 'piece' },
          { name: 'Onion', quantity: 1, unit: 'piece' },
          { name: 'Carrot', quantity: 2, unit: 'piece' },
        ],
        instructions: steps(),
      })
    ).body.id;

    noneId = (
      await create({
        title: 'E2E Search None',
        description: 'Nothing in common.',
        ingredients: [
          { name: 'Paneer', quantity: 200, unit: 'g' },
          { name: 'Cashew', quantity: 10, unit: 'piece' },
        ],
        instructions: steps(),
      })
    ).body.id;

    staplesId = (
      await create({
        title: 'E2E Search Staples Only',
        description: 'Only salt and water — unscorable.',
        ingredients: [
          { name: 'Salt', quantity: 1, unit: 'tsp' },
          { name: 'Water', quantity: 1, unit: 'cup' },
        ],
        instructions: steps(),
      })
    ).body.id;

    nonVegId = (
      await create({
        title: 'E2E Search Non Veg',
        description: 'An egg dish for the veg filter.',
        isVeg: false,
        ingredients: [
          { name: 'Egg', quantity: 2, unit: 'piece' },
          { name: 'Onion', quantity: 1, unit: 'piece' },
        ],
        instructions: steps(),
      })
    ).body.id;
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

  const KITCHEN = ['Potato', 'Onion', 'Tomato', 'Rice'];

  async function search(body: Record<string, unknown>) {
    return request(app.getHttpServer())
      .post('/api/v1/search/ingredients')
      .send(body)
      .expect(201);
  }

  function itemById(res: { body: { items: Array<{ recipe: { id: string }; match: MatchShape }> } }, id: string) {
    return res.body.items.find((i) => i.recipe.id === id);
  }

  it('rejects an empty ingredients list → 422', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/search/ingredients')
      .send({ ingredients: [] })
      .expect(422);
  });

  it('rejects unknown body keys → 422 (whitelist)', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/search/ingredients')
      .send({ ingredients: ['Potato'], bogus: 1 })
      .expect(422);
  });

  it('full match → 100%, correct missing/matched lists, ranked first', async () => {
    const res = await search({ ingredients: KITCHEN });
    const full = itemById(res, fullId);
    expect(full).toBeDefined();
    expect(full!.match).toEqual({
      matched: 4,
      total: 4,
      percent: 100,
      missing: [],
      matchedNames: ['Potato', 'Onion', 'Tomato', 'Rice'],
    });
    // Full match leads the ranking: everything below it must score lower.
    expect(res.body.items[0].match.percent).toBe(100);
    const fullIndex = res.body.items.findIndex(
      (i: { recipe: { id: string } }) => i.recipe.id === fullId,
    );
    const firstBelow = res.body.items.findIndex(
      (i: { match: { percent: number } }) => i.match.percent < 100,
    );
    expect(fullIndex).toBeGreaterThanOrEqual(0);
    expect(fullIndex).toBeLessThan(firstBelow === -1 ? res.body.items.length : firstBelow);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(5);
  });

  it('partial match → 67% with exactly the missing ingredient', async () => {
    const res = await search({ ingredients: KITCHEN });
    const partial = itemById(res, partialId);
    expect(partial).toBeDefined();
    expect(partial!.match).toMatchObject({
      matched: 2,
      total: 3,
      percent: 67,
      missing: ['Carrot'],
      matchedNames: ['Potato', 'Onion'],
    });
  });

  it('zero-match recipes are omitted by default and appear with allowZero', async () => {
    const res = await search({ ingredients: KITCHEN });
    expect(itemById(res, noneId)).toBeUndefined();

    // The fixture ranks last (0%); page through the scorable seed catalog
    // (clampLimit caps pages at 50) so the bigger catalog cannot hide it.
    let withZero = await search({ ingredients: KITCHEN, allowZero: true, limit: 50, page: 1 });
    let none = itemById(withZero, noneId);
    for (let page = 2; !none && page <= withZero.body.meta.totalPages; page += 1) {
      withZero = await search({ ingredients: KITCHEN, allowZero: true, limit: 50, page });
      none = itemById(withZero, noneId);
    }
    expect(none).toBeDefined();
    expect(none!.match).toMatchObject({ percent: 0, matched: 0, total: 2 });
  });

  it('staples-only recipes are excluded even with allowZero (unscorable)', async () => {
    const res = await search({ ingredients: KITCHEN, allowZero: true });
    expect(itemById(res, staplesId)).toBeUndefined();
  });

  it('alias input "aloo" resolves to Potato (FR-3.2)', async () => {
    const res = await search({ ingredients: ['aloo'] });
    const full = itemById(res, fullId);
    expect(full).toBeDefined();
    expect(full!.match).toMatchObject({ matched: 1, total: 4, percent: 25, missing: ['Onion', 'Tomato', 'Rice'] });

    const byId = await search({ ingredients: ['aloo'] });
    expect(itemById(byId, partialId)).toBeDefined();
  });

  it('filters compose: maxTotalTime (prep+cook), veg, cuisine', async () => {
    const tight = await search({ ingredients: KITCHEN, filters: { maxTotalTime: 15 } });
    expect(itemById(tight, fullId)).toBeUndefined(); // 20 min
    expect(itemById(tight, partialId)).toBeDefined(); // 10 min

    const nonVegOnly = await search({ ingredients: KITCHEN, filters: { veg: false } });
    expect(itemById(nonVegOnly, fullId)).toBeUndefined();
    expect(itemById(nonVegOnly, nonVegId)).toBeDefined(); // 1/2 → 50%

    const vegOnly = await search({ ingredients: KITCHEN, filters: { veg: true } });
    expect(itemById(vegOnly, fullId)).toBeDefined();
    expect(itemById(vegOnly, nonVegId)).toBeUndefined();

    const italian = await search({ ingredients: KITCHEN, filters: { cuisine: 'italian' } });
    expect(itemById(italian, fullId)).toBeUndefined();

    // Removing the filter widens the result set again.
    const widened = await search({ ingredients: KITCHEN });
    expect(itemById(widened, fullId)).toBeDefined();
  });

  it('sorts by time when asked', async () => {
    const res = await search({ ingredients: KITCHEN, sort: 'time' });
    const times = res.body.items.map(
      (i: { recipe: { prepTimeMin: number; cookTimeMin: number } }) =>
        i.recipe.prepTimeMin + i.recipe.cookTimeMin,
    );
    const sorted = [...times].sort((a, b) => a - b);
    expect(times).toEqual(sorted);
  });

  it('text search finds "pulao" and the typo "pulav" via trigram (C4)', async () => {
    const exact = await request(app.getHttpServer())
      .get('/api/v1/search')
      .query({ q: 'pulao' })
      .expect(200);
    expect(
      exact.body.items.some((r: { slug: string }) => r.slug.startsWith('veg-pulao')),
    ).toBe(true);

    const typo = await request(app.getHttpServer())
      .get('/api/v1/search')
      .query({ q: 'pulav' })
      .expect(200);
    expect(
      typo.body.items.some((r: { slug: string }) => r.slug.startsWith('veg-pulao')),
    ).toBe(true);
  });

  it('text search without q returns the newest public recipes', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/search').expect(200);
    expect(res.body.items.length).toBeGreaterThan(0);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(res.body.items.length);
  });

  it('ingredient search answers p95 < 500 ms locally', async () => {
    const runs: number[] = [];
    for (let i = 0; i < 7; i++) {
      const started = performance.now();
      await search({ ingredients: KITCHEN });
      runs.push(performance.now() - started);
    }
    runs.sort((a, b) => a - b);
    const p95 = runs[Math.min(runs.length - 1, Math.ceil(runs.length * 0.95) - 1)];
    expect(p95).toBeLessThan(500);
  });
});
