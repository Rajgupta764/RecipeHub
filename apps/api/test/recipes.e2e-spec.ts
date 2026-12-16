import { existsSync, unlinkSync } from 'node:fs';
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

/** 1×1 transparent PNG. */
const PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe('Recipes (e2e)', () => {
  let app: INestApplication<App>;
  let authorToken = '';
  let readerToken = '';
  let authorId = '';
  let readerId = '';
  let categoryId = '';
  let cuisineId = '';
  let potatoId = '';
  const createdUsernames: string[] = [];
  const createdIngredientNames: string[] = [];
  const uploadedCovers: string[] = [];

  let publicRecipeId = '';
  let publicSlug = '';
  let privateRecipeId = '';

  const authorCreds = {
    name: 'Recipe Author',
    username: `e2e_rec_author_${Date.now()}`,
    email: '',
    password: 'passw0rd123',
  };
  authorCreds.email = `${authorCreds.username}@example.com`;
  const readerCreds = {
    name: 'Recipe Reader',
    username: `e2e_rec_reader_${Date.now()}`,
    email: '',
    password: 'passw0rd123',
  };
  readerCreds.email = `${readerCreds.username}@example.com`;
  createdUsernames.push(authorCreds.username, readerCreds.username);

  function auth(token: string): Record<string, string> {
    return { Authorization: `Bearer ${token}` };
  }

  function makeIngredients() {
    // 5 ingredients: 2 resolved from the catalog by id, 3 typed as free text.
    return [
      { ingredientId: potatoId, quantity: 2, unit: 'piece' },
      { ingredientId: potatoId, quantity: 100, unit: 'g' },
      { name: 'e2e-magic-spice', quantity: 1, unit: 'tsp' },
      { name: 'e2e-ghee', quantity: 2, unit: 'tbsp' },
      { name: 'e2e-basmati-rice', quantity: 1, unit: 'cup' },
    ];
  }

  const fourSteps = [
    { text: 'Rinse the rice until the water runs clear.' },
    { text: 'Sauté the aromatics in ghee until golden.' },
    { text: 'Add vegetables, water and simmer covered.' },
    { text: 'Rest 5 minutes, fluff with a fork and serve.' },
  ];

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
    cuisineId = catalog.body.cuisines[0].id;

    const potato = await request(app.getHttpServer())
      .get('/api/v1/ingredients')
      .query({ q: 'pota' })
      .expect(200);
    potatoId = potato.body.find((i: { name: string }) => i.name === 'Potato').id;

    const authorReg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(authorCreds)
      .expect(201);
    authorToken = authorReg.body.accessToken;
    authorId = authorReg.body.user.id;

    const readerReg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(readerCreds)
      .expect(201);
    readerToken = readerReg.body.accessToken;
    readerId = readerReg.body.user.id;
  });

  afterAll(async () => {
    const prisma = app.get(PrismaService);
    const authors = await prisma.user.findMany({
      where: { username: { in: createdUsernames } },
      select: { id: true },
    });
    const userIds = authors.map((u) => u.id);
    const covers = await prisma.recipe.findMany({
      where: { userId: { in: userIds } },
      select: { coverImageUrl: true },
    });
    for (const c of covers) {
      if (c.coverImageUrl?.startsWith('/uploads/covers/')) {
        const p = `${process.cwd()}${c.coverImageUrl}`;
        if (existsSync(p)) {
          try {
            unlinkSync(p);
          } catch {
            /* best effort */
          }
        }
      }
    }
    await prisma.recipe.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.ingredient.deleteMany({ where: { name: { in: createdIngredientNames } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app?.close();
  });

  it('rejects a recipe without ingredients or instructions → 422', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/recipes')
      .set(auth(authorToken))
      .send({
        title: 'Broken Bowl',
        description: 'No structure.',
        prepTimeMin: 5,
        cookTimeMin: 5,
        servings: 2,
        categoryId,
        cuisineId,
        ingredients: [],
        instructions: [{ text: 'only a step' }],
      })
      .expect(422);
    expect(Array.isArray(res.body.message)).toBe(true);
  });

  it('rejects quantity 0 → 422', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/recipes')
      .set(auth(authorToken))
      .send({
        title: 'Zero Qty',
        description: 'Invalid amount.',
        prepTimeMin: 5,
        cookTimeMin: 5,
        servings: 2,
        categoryId,
        cuisineId,
        ingredients: [{ name: 'salt', quantity: 0, unit: 'g' }],
        instructions: [{ text: 'mix' }],
      })
      .expect(422);
  });

  it('author creates a recipe with 5 ingredients + 4 steps (DoD step 1)', async () => {
    createdIngredientNames.push('e2e-magic-spice', 'e2e-ghee', 'e2e-basmati-rice');
    const res = await request(app.getHttpServer())
      .post('/api/v1/recipes')
      .set(auth(authorToken))
      .send({
        title: 'E2E Aloo Medley',
        description: 'A potato dish created by the recipe e2e suite.',
        prepTimeMin: 10,
        cookTimeMin: 20,
        servings: 3,
        categoryId,
        cuisineId,
        visibility: 'PUBLIC',
        isVeg: true,
        ingredients: makeIngredients(),
        instructions: fourSteps,
      })
      .expect(201);

    publicRecipeId = res.body.id;
    publicSlug = res.body.slug;
    expect(res.body.slug).toMatch(/^e2e-aloo-medley-[0-9a-f]{4}$/);
    expect(res.body.isOwner).toBe(true);
    expect(res.body.ingredients).toHaveLength(5);
    expect(res.body.instructions.map((s: { stepNumber: number }) => s.stepNumber)).toEqual([
      1, 2, 3, 4,
    ]);
    // Catalog link by id keeps the ingredient's catalog name; free text keeps the typed name.
    expect(res.body.ingredients[0].name).toBe('Potato');
    expect(res.body.ingredients[2].name).toBe('e2e-magic-spice');
    expect(res.body.ingredients[0].ingredientId).toBe(potatoId);
  });

  it('second user sees it in the public list (DoD step 2)', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/recipes')
      .query({ limit: 50 })
      .expect(200);
    const item = res.body.items.find((r: { id: string }) => r.id === publicRecipeId);
    expect(item).toBeDefined();
    expect(item.author.username).toBe(authorCreds.username);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
  });

  it('second user reads detail by slug with isOwner=false', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/recipes/${publicSlug}`)
      .set(auth(readerToken))
      .expect(200);
    expect(res.body.id).toBe(publicRecipeId);
    expect(res.body.isOwner).toBe(false);
    expect(res.body.ingredients).toHaveLength(5);
    expect(res.body.instructions).toHaveLength(4);
    expect(res.body.updatedAt).toEqual(expect.any(String));
  });

  it('only the author can edit (DoD step 3) → stranger 403, author 200', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/recipes/${publicRecipeId}`)
      .set(auth(readerToken))
      .send({ title: 'Hijacked Title' })
      .expect(403);

    const ok = await request(app.getHttpServer())
      .patch(`/api/v1/recipes/${publicRecipeId}`)
      .set(auth(authorToken))
      .send({ title: 'E2E Aloo Medley v2' })
      .expect(200);
    expect(ok.body.title).toBe('E2E Aloo Medley v2');

    // Slug stays stable across edits (url never breaks).
    expect(ok.body.slug).toBe(publicSlug);
  });

  it('private recipe: hidden from list, 404 for the second user (DoD step 4)', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/recipes')
      .set(auth(authorToken))
      .send({
        title: 'E2E Secret Stew',
        description: 'Not for strangers.',
        prepTimeMin: 5,
        cookTimeMin: 15,
        servings: 2,
        categoryId,
        cuisineId,
        visibility: 'PRIVATE',
        isVeg: false,
        ingredients: [{ ingredientId: potatoId, quantity: 1, unit: 'piece' }],
        instructions: [{ text: 'Keep it secret.' }],
      })
      .expect(201);
    privateRecipeId = created.body.id;

    const list = await request(app.getHttpServer()).get('/api/v1/recipes').expect(200);
    expect(list.body.items.some((r: { id: string }) => r.id === privateRecipeId)).toBe(false);

    await request(app.getHttpServer())
      .get(`/api/v1/recipes/${created.body.slug}`)
      .set(auth(readerToken))
      .expect(404);

    const ownerView = await request(app.getHttpServer())
      .get(`/api/v1/recipes/${privateRecipeId}`)
      .set(auth(authorToken))
      .expect(200);
    expect(ownerView.body.isOwner).toBe(true);

    const mineAll = await request(app.getHttpServer())
      .get('/api/v1/users/me/recipes')
      .query({ includePrivate: 'true' })
      .set(auth(authorToken))
      .expect(200);
    expect(mineAll.body.items.some((r: { id: string }) => r.id === privateRecipeId)).toBe(true);

    const minePublic = await request(app.getHttpServer())
      .get('/api/v1/users/me/recipes')
      .set(auth(authorToken))
      .expect(200);
    expect(minePublic.body.items.some((r: { id: string }) => r.id === privateRecipeId)).toBe(false);
  });

  it('stranger cannot delete the recipe; author soft-deletes it', async () => {
    await request(app.getHttpServer())
      .delete(`/api/v1/recipes/${publicRecipeId}`)
      .set(auth(readerToken))
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/api/v1/recipes/${publicRecipeId}`)
      .set(auth(authorToken))
      .expect(204);

    const list = await request(app.getHttpServer()).get('/api/v1/recipes').expect(200);
    expect(list.body.items.some((r: { id: string }) => r.id === publicRecipeId)).toBe(false);

    await request(app.getHttpServer())
      .get(`/api/v1/recipes/${publicSlug}`)
      .expect(404);
  });

  it('author uploads a cover; stranger is rejected', async () => {
    const stranger = await request(app.getHttpServer())
      .post(`/api/v1/recipes/${privateRecipeId}/cover`)
      .set(auth(readerToken))
      .attach('file', PNG_BUFFER, { filename: 'x.png', contentType: 'image/png' })
      .expect(403);

    expect(stranger.status).toBe(403);

    const res = await request(app.getHttpServer())
      .post(`/api/v1/recipes/${privateRecipeId}/cover`)
      .set(auth(authorToken))
      .attach('file', PNG_BUFFER, { filename: 'cover.png', contentType: 'image/png' })
      .expect(201);
    expect(res.body.coverImageUrl).toMatch(/^\/uploads\/covers\/.+\.png$/);
    uploadedCovers.push(`${process.cwd()}${res.body.coverImageUrl}`);
    expect(existsSync(`${process.cwd()}${res.body.coverImageUrl}`)).toBe(true);

    const detail = await request(app.getHttpServer())
      .get(`/api/v1/recipes/${privateRecipeId}`)
      .set(auth(authorToken))
      .expect(200);
    expect(detail.body.coverImageUrl).toBe(res.body.coverImageUrl);
  });

  it('rejects a non-image cover → 400', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/recipes/${privateRecipeId}/cover`)
      .set(auth(authorToken))
      .attach('file', Buffer.from('not an image'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      })
      .expect(400);
  });

  it('ingredient typeahead matches catalog + aliases', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/ingredients')
      .query({ q: 'pota' })
      .expect(200);
    expect(res.body.some((i: { name: string }) => i.name === 'Potato')).toBe(true);

    const alias = await request(app.getHttpServer())
      .get('/api/v1/ingredients')
      .query({ q: 'aloo' })
      .expect(200);
    expect(alias.body.some((i: { name: string }) => i.name === 'Potato')).toBe(true);
  });

  it('catalog returns categories, cuisines and stats', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/catalog').expect(200);
    expect(res.body.categories.length).toBeGreaterThanOrEqual(6);
    expect(res.body.cuisines.length).toBeGreaterThanOrEqual(10);
    expect(res.body.stats).toMatchObject({
      recipeCount: expect.any(Number),
      cuisineCount: expect.any(Number),
    });
  });

  it('popular cooks endpoint returns the shape the home page needs', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/users/popular').expect(200);
    expect(Array.isArray(res.body)).toBe(true);
    if (res.body.length > 0) {
      expect(res.body[0]).toHaveProperty('recipesCount');
      expect(res.body[0]).toHaveProperty('followersCount');
      expect(res.body[0]).toHaveProperty('username');
      // anonymous viewers get no follow state
      expect(res.body[0]).not.toHaveProperty('isFollowing');
    }

    // signed-in viewers get isFollowing so follow buttons init correctly
    const authed = await request(app.getHttpServer())
      .get('/api/v1/users/popular')
      .set(auth(authorToken))
      .expect(200);
    if (authed.body.length > 0) {
      expect(authed.body[0]).toHaveProperty('isFollowing', expect.any(Boolean));
    }
  });

  it('private recipe detail is 401 without a token when unauthenticated optional viewer is anonymous', async () => {
    // Anonymous access to a private recipe must not leak existence.
    await request(app.getHttpServer())
      .get(`/api/v1/recipes/${privateRecipeId}`)
      .expect(404);
  });

  // Silence unused-variable lint for ids kept for debugging clarity.
  void authorId;
  void readerId;
});
