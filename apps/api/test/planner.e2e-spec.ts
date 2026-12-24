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

interface EntryShape {
  id: string;
  date: string;
  slot: string;
  recipeId: string;
  servings: number;
  completed: boolean;
  recipe: { id: string; title: string; slug: string; category: { name: string; slug: string } };
}

interface ItemShape {
  id: string;
  name: string;
  quantity: number | null;
  unit: string | null;
  source: string;
  checked: boolean;
  position: number;
  origins: { title: string; slug: string }[];
}

/** Phase 6 — E1–E4 meal plans + F1–F3 grocery list (FR-5.x / FR-6.x). */
describe('Planner (e2e)', () => {
  let app: INestApplication<App>;
  let actorToken = '';
  let lurkerToken = '';

  const stamp = Date.now();
  const actor = {
    name: 'Planner Actor',
    username: `e2e_plan_a_${stamp}`,
    email: `e2e_plan_a_${stamp}@example.com`,
    password: 'passw0rd123',
  };
  const lurker = {
    name: 'Planner Lurker',
    username: `e2e_plan_b_${stamp}`,
    email: `e2e_plan_b_${stamp}@example.com`,
    password: 'passw0rd123',
  };

  // Week under test: Monday 2026-12-14 .. Sunday 2026-12-20.
  const WEEK = '2026-12-14';
  const MON = '2026-12-14';
  const TUE = '2026-12-15';
  const NEXT_MON = '2026-12-21';

  // Fixtures.
  let categoryId = '';
  let cuisineId = '';
  let recipeA = ''; // servings 4, Flour 500 g + Sugar 2 tbsp
  let recipeB = ''; // servings 2, Flour 200 g
  let lurkerPrivate = '';
  let planId = '';
  let listId = '';
  let flourItemId = '';
  let oilItemId = '';
  let lurkerPlanId = '';
  let lurkerListId = '';
  let lurkerItemId = '';

  const asUser = (token: string) => ({ Authorization: `Bearer ${token}` });
  const asActor = () => asUser(actorToken);
  const asLurker = () => asUser(lurkerToken);

  async function register(creds: { name: string; username: string; email: string; password: string }) {
    const res = await request(app.getHttpServer()).post('/api/v1/auth/register').send(creds).expect(201);
    return { token: res.body.accessToken as string, id: res.body.user.id as string };
  }

  const createRecipe = (token: string, body: Record<string, unknown>) =>
    request(app.getHttpServer())
      .post('/api/v1/recipes')
      .set(asUser(token))
      .send({
        prepTimeMin: 10,
        cookTimeMin: 10,
        servings: 2,
        description: 'A recipe used by planner e2e tests.',
        categoryId,
        cuisineId,
        instructions: [{ text: 'Mix everything together.' }, { text: 'Cook until done.' }],
        ...body,
      })
      .expect(201);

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
    cuisineId = catalog.body.cuisines.find((c: { slug: string }) => c.slug === 'indian').id;

    const a = await register(actor);
    actorToken = a.token;
    const b = await register(lurker);
    lurkerToken = b.token;

    const recA = await createRecipe(actorToken, {
      title: 'E2E Planner Pancakes',
      servings: 4,
      ingredients: [
        { name: 'Flour', quantity: 500, unit: 'g' },
        { name: 'Sugar', quantity: 2, unit: 'tbsp' },
      ],
    });
    recipeA = recA.body.id;

    const recB = await createRecipe(actorToken, {
      title: 'E2E Planner Soup',
      servings: 2,
      ingredients: [{ name: 'Flour', quantity: 200, unit: 'g' }],
    });
    recipeB = recB.body.id;

    const priv = await createRecipe(lurkerToken, {
      title: 'E2E Planner Secret Loaf',
      visibility: 'PRIVATE',
      ingredients: [{ name: 'Flour', quantity: 100, unit: 'g' }],
    });
    lurkerPrivate = priv.body.id;
  });

  afterAll(async () => {
    const prisma = app.get(PrismaService);
    const users = [];
    for (const u of [actor, lurker]) {
      const user = await prisma.user.findUnique({
        where: { username: u.username },
        select: { id: true },
      });
      if (user) users.push(user.id);
    }
    // mealEntry.recipe is Restrict and lurker's plan references actor's recipe:
    // drop every plan/list first, then recipes, then users.
    await prisma.mealPlan.deleteMany({ where: { userId: { in: users } } });
    await prisma.groceryList.deleteMany({ where: { userId: { in: users } } });
    await prisma.recipe.deleteMany({ where: { userId: { in: users } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await app?.close();
  });

  // ------------------------------------------------------------------- E1
  describe('E1 — weekly plan get-or-create', () => {
    it('GET ?weekStart mid-week normalizes to Monday and auto-creates', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/meal-plans')
        .query({ weekStart: '2026-12-16' }) // Wednesday
        .set(asActor())
        .expect(200);
      expect(res.body.weekStart).toBe(WEEK);
      expect(res.body.entries).toEqual([]);
      expect(typeof res.body.id).toBe('string');
      planId = res.body.id;
    });

    it('same week → same plan id (no duplicates)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/meal-plans')
        .query({ weekStart: WEEK })
        .set(asActor())
        .expect(200);
      expect(res.body.id).toBe(planId);
    });

    it('POST create → same plan id (FR-5.2)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/meal-plans')
        .set(asActor())
        .send({ weekStart: WEEK })
        .expect(201);
      expect(res.body.id).toBe(planId);
      expect(res.body.weekStart).toBe(WEEK);
    });

    it('malformed weekStart → 422', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/meal-plans')
        .query({ weekStart: '16-12-2026' })
        .set(asActor())
        .expect(422);
    });
  });

  // ------------------------------------------------------------------- E2
  describe('E2 — entry upsert/replace + guards', () => {
    it('PUT creates the LUNCH and DINNER cells', async () => {
      const lunch = await request(app.getHttpServer())
        .put(`/api/v1/meal-plans/${planId}/entries`)
        .set(asActor())
        .send({ date: MON, slot: 'LUNCH', recipeId: recipeA, servings: 2 })
        .expect(200);
      expect(lunch.body.entry).toMatchObject({
        date: MON,
        slot: 'LUNCH',
        recipeId: recipeA,
        servings: 2,
        completed: false,
      });
      expect(lunch.body.entry.recipe.title).toBe('E2E Planner Pancakes');

      const dinner = await request(app.getHttpServer())
        .put(`/api/v1/meal-plans/${planId}/entries`)
        .set(asActor())
        .send({ date: MON, slot: 'DINNER', recipeId: recipeB, servings: 2 })
        .expect(200);
      expect(dinner.body.entry.slot).toBe('DINNER');
    });

    it('PUT on an occupied cell replaces it in place (FR-5.5)', async () => {
      const before = await request(app.getHttpServer())
        .get('/api/v1/meal-plans')
        .query({ weekStart: WEEK })
        .set(asActor())
        .expect(200);
      expect(before.body.entries).toHaveLength(2);
      const dinnerBefore = before.body.entries.find((e: EntryShape) => e.slot === 'DINNER');
      expect(dinnerBefore.servings).toBe(2);

      const replaced = await request(app.getHttpServer())
        .put(`/api/v1/meal-plans/${planId}/entries`)
        .set(asActor())
        .send({ date: MON, slot: 'DINNER', recipeId: recipeB, servings: 3 })
        .expect(200);
      expect(replaced.body.entry.id).toBe(dinnerBefore.id);
      expect(replaced.body.entry.servings).toBe(3);

      // Restore servings 2 — grocery math below depends on it.
      await request(app.getHttpServer())
        .put(`/api/v1/meal-plans/${planId}/entries`)
        .set(asActor())
        .send({ date: MON, slot: 'DINNER', recipeId: recipeB, servings: 2 })
        .expect(200);

      const after = await request(app.getHttpServer())
        .get('/api/v1/meal-plans')
        .query({ weekStart: WEEK })
        .set(asActor())
        .expect(200);
      expect(after.body.entries).toHaveLength(2);
    });

    it('date outside the plan week → 400', async () => {
      await request(app.getHttpServer())
        .put(`/api/v1/meal-plans/${planId}/entries`)
        .set(asActor())
        .send({ date: NEXT_MON, slot: 'LUNCH', recipeId: recipeA, servings: 2 })
        .expect(400);
    });

    it('unknown recipe → 404', async () => {
      await request(app.getHttpServer())
        .put(`/api/v1/meal-plans/${planId}/entries`)
        .set(asActor())
        .send({ date: TUE, slot: 'LUNCH', recipeId: '00000000-0000-4000-8000-000000000000', servings: 2 })
        .expect(404);
    });

    it("another user's private recipe → 404", async () => {
      await request(app.getHttpServer())
        .put(`/api/v1/meal-plans/${planId}/entries`)
        .set(asActor())
        .send({ date: TUE, slot: 'LUNCH', recipeId: lurkerPrivate, servings: 2 })
        .expect(404);
    });

    it('servings outside 1–20 and unknown slot → 422', async () => {
      await request(app.getHttpServer())
        .put(`/api/v1/meal-plans/${planId}/entries`)
        .set(asActor())
        .send({ date: MON, slot: 'LUNCH', recipeId: recipeA, servings: 21 })
        .expect(422);
      await request(app.getHttpServer())
        .put(`/api/v1/meal-plans/${planId}/entries`)
        .set(asActor())
        .send({ date: MON, slot: 'SNACK', recipeId: recipeA, servings: 2 })
        .expect(422);
    });

    it("FR-5.7 — another user cannot mutate A's plan (403)", async () => {
      await request(app.getHttpServer())
        .put(`/api/v1/meal-plans/${planId}/entries`)
        .set(asLurker())
        .send({ date: TUE, slot: 'LUNCH', recipeId: recipeA, servings: 2 })
        .expect(403);
      await request(app.getHttpServer())
        .delete(`/api/v1/meal-plans/${planId}/entries`)
        .query({ date: MON, slot: 'LUNCH' })
        .set(asLurker())
        .expect(403);
      await request(app.getHttpServer())
        .patch(`/api/v1/meal-plans/${planId}/entries/complete`)
        .set(asLurker())
        .send({ date: MON, slot: 'LUNCH', completed: true })
        .expect(403);
    });
  });

  // ------------------------------------------------------------------- E3
  describe('E3 — completed flag + delete', () => {
    it('complete → 200 and persists across a fresh GET (FR-5.6)', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/meal-plans/${planId}/entries/complete`)
        .set(asActor())
        .send({ date: MON, slot: 'LUNCH', completed: true })
        .expect(200);

      const res = await request(app.getHttpServer())
        .get('/api/v1/meal-plans')
        .query({ weekStart: WEEK })
        .set(asActor())
        .expect(200);
      const lunch = res.body.entries.find((e: EntryShape) => e.slot === 'LUNCH');
      expect(lunch.completed).toBe(true);

      // Toggle DINNER true then back false — both directions persist.
      await request(app.getHttpServer())
        .patch(`/api/v1/meal-plans/${planId}/entries/complete`)
        .set(asActor())
        .send({ date: MON, slot: 'DINNER', completed: true })
        .expect(200);
      const on = await request(app.getHttpServer())
        .get('/api/v1/meal-plans')
        .query({ weekStart: WEEK })
        .set(asActor())
        .expect(200);
      expect(on.body.entries.find((e: EntryShape) => e.slot === 'DINNER').completed).toBe(true);

      await request(app.getHttpServer())
        .patch(`/api/v1/meal-plans/${planId}/entries/complete`)
        .set(asActor())
        .send({ date: MON, slot: 'DINNER', completed: false })
        .expect(200);
    });

    it('complete on an empty cell → 404', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/meal-plans/${planId}/entries/complete`)
        .set(asActor())
        .send({ date: TUE, slot: 'BREAKFAST', completed: true })
        .expect(404);
    });

    it('DELETE removes the cell and is idempotent → 204', async () => {
      await request(app.getHttpServer())
        .delete(`/api/v1/meal-plans/${planId}/entries`)
        .query({ date: MON, slot: 'DINNER' })
        .set(asActor())
        .expect(204);

      const res = await request(app.getHttpServer())
        .get('/api/v1/meal-plans')
        .query({ weekStart: WEEK })
        .set(asActor())
        .expect(200);
      expect(res.body.entries).toHaveLength(1);
      expect(res.body.entries[0].slot).toBe('LUNCH');

      await request(app.getHttpServer())
        .delete(`/api/v1/meal-plans/${planId}/entries`)
        .query({ date: MON, slot: 'DINNER' })
        .set(asActor())
        .expect(204);
    });
  });

  // ------------------------------------------------------------------- E4
  describe('E4 — history', () => {
    it('GET /meal-plans returns latest weeks with counts', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/meal-plans')
        .set(asActor())
        .expect(200);
      expect(Array.isArray(res.body.items)).toBe(true);
      const ours = res.body.items.find((w: { weekStart: string }) => w.weekStart === WEEK);
      expect(ours).toBeDefined();
      expect(ours.entryCount).toBe(1);
      expect(ours.completedCount).toBe(1);
    });
  });

  // ------------------------------------------------------------------- F1/F2
  describe('F1/F2 — generation + unit merge', () => {
    // Restore the DINNER cell (deleted in E3) — grocery math uses both entries.
    beforeAll(async () => {
      await request(app.getHttpServer())
        .put(`/api/v1/meal-plans/${planId}/entries`)
        .set(asActor())
        .send({ date: MON, slot: 'DINNER', recipeId: recipeB, servings: 2 })
        .expect(200);
    });

    it('POST from-plan scales entries and merges units (450 g + 1 tbsp)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/grocery-lists/from-plan')
        .set(asActor())
        .send({ mealPlanId: planId })
        .expect(201);
      listId = res.body.id;
      expect(res.body.weekStart).toBe(WEEK);
      expect(res.body.mealPlanId).toBe(planId);

      const items: ItemShape[] = res.body.items;
      const flour = items.find((i) => i.name === 'Flour');
      expect(flour).toBeDefined();
      if (!flour) throw new Error('expected Flour in generated list');
      // 500 g @4 served ×2 → 250; 200 g @2 served ×2 → 200 → 450 g (hand-verified DoD).
      expect(flour).toMatchObject({ quantity: 450, unit: 'g', source: 'GENERATED', checked: false });
      const flourTitles = flour.origins.map((o) => o.title).sort();
      expect(flourTitles).toEqual(['E2E Planner Pancakes', 'E2E Planner Soup']);
      flourItemId = flour.id;

      const sugar = items.find((i) => i.name === 'Sugar');
      expect(sugar).toMatchObject({ quantity: 1, unit: 'tbsp', source: 'GENERATED' });

      // Positions are contiguous from 0.
      expect(items.map((i) => i.position)).toEqual(items.map((_, idx) => idx));
    });

    it('FR-6.7 — another user cannot generate from A’s plan → 403', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/grocery-lists/from-plan')
        .set(asLurker())
        .send({ mealPlanId: planId })
        .expect(403);
    });
  });

  // ------------------------------------------------------------------- F3
  describe('F3 — read, check-off, manual items, regeneration', () => {
    it('GET list by week → same items (FR-6.4)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/grocery-lists')
        .query({ weekStart: WEEK })
        .set(asActor())
        .expect(200);
      expect(res.body.id).toBe(listId);
      expect(res.body.items.length).toBeGreaterThanOrEqual(2);
    });

    it('GET for a week without a list → 404 (no auto-create)', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/grocery-lists')
        .query({ weekStart: '2026-11-02' })
        .set(asActor())
        .expect(404);
    });

    it('GET without weekStart → 422', async () => {
      await request(app.getHttpServer()).get('/api/v1/grocery-lists').set(asActor()).expect(422);
    });

    it('PATCH check-off persists (FR-6.5)', async () => {
      await request(app.getHttpServer())
        .patch(`/api/v1/grocery-items/${flourItemId}`)
        .set(asActor())
        .send({ checked: true })
        .expect(200);

      const res = await request(app.getHttpServer())
        .get('/api/v1/grocery-lists')
        .query({ weekStart: WEEK })
        .set(asActor())
        .expect(200);
      expect(res.body.items.find((i: ItemShape) => i.id === flourItemId).checked).toBe(true);
    });

    it('POST manual item appends with source MANUAL', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/grocery-lists/${listId}/items`)
        .set(asActor())
        .send({ name: 'Olive Oil', quantity: 1, unit: 'bottle' })
        .expect(201);
      expect(res.body.item).toMatchObject({
        name: 'Olive Oil',
        quantity: 1,
        unit: 'bottle',
        source: 'MANUAL',
        checked: false,
      });
      oilItemId = res.body.item.id;
    });

    it('regeneration replaces GENERATED, keeps MANUAL (FR-6.6)', async () => {
      // Add a second day of Pancakes: +250 g flour → 700 g total.
      await request(app.getHttpServer())
        .put(`/api/v1/meal-plans/${planId}/entries`)
        .set(asActor())
        .send({ date: TUE, slot: 'LUNCH', recipeId: recipeA, servings: 2 })
        .expect(200);

      const res = await request(app.getHttpServer())
        .post('/api/v1/grocery-lists/from-plan')
        .set(asActor())
        .send({ mealPlanId: planId })
        .expect(201);

      const items: ItemShape[] = res.body.items;
      const flours = items.filter((i) => i.name === 'Flour');
      expect(flours).toHaveLength(1); // old GENERATED row replaced, not duplicated
      expect(flours[0]).toMatchObject({ quantity: 700, unit: 'g', checked: false }); // fresh row
      // Pancakes now planned twice → Sugar 1 tbsp ×2 → 2 tbsp.
      expect(items.find((i) => i.name === 'Sugar')).toMatchObject({ quantity: 2, unit: 'tbsp' });

      const oil = items.find((i) => i.name === 'Olive Oil');
      expect(oil).toBeDefined();
      if (!oil) throw new Error('expected MANUAL Olive Oil to survive regeneration');
      expect(oil.source).toBe('MANUAL');
      flourItemId = flours[0].id;
    });

    it('manual item without a name → 422', async () => {
      await request(app.getHttpServer())
        .post(`/api/v1/grocery-lists/${listId}/items`)
        .set(asActor())
        .send({ quantity: 2, unit: 'x' })
        .expect(422);
    });

    it('DELETE removes an item → 204, then it is gone (FR-6.7)', async () => {
      await request(app.getHttpServer())
        .delete(`/api/v1/grocery-items/${oilItemId}`)
        .set(asActor())
        .expect(204);

      const res = await request(app.getHttpServer())
        .get('/api/v1/grocery-lists')
        .query({ weekStart: WEEK })
        .set(asActor())
        .expect(200);
      expect(res.body.items.find((i: ItemShape) => i.id === oilItemId)).toBeUndefined();
    });

    it('FR-6.7 — another user cannot touch A’s list items (403)', async () => {
      // Lurker generates their own list so they own an item.
      const plan = await request(app.getHttpServer())
        .get('/api/v1/meal-plans')
        .query({ weekStart: WEEK })
        .set(asLurker())
        .expect(200);
      lurkerPlanId = plan.body.id;
      await request(app.getHttpServer())
        .put(`/api/v1/meal-plans/${lurkerPlanId}/entries`)
        .set(asLurker())
        .send({ date: MON, slot: 'LUNCH', recipeId: recipeA, servings: 4 })
        .expect(200);
      const gen = await request(app.getHttpServer())
        .post('/api/v1/grocery-lists/from-plan')
        .set(asLurker())
        .send({ mealPlanId: lurkerPlanId })
        .expect(201);
      lurkerListId = gen.body.id;
      const manual = await request(app.getHttpServer())
        .post(`/api/v1/grocery-lists/${lurkerListId}/items`)
        .set(asLurker())
        .send({ name: 'Lurker Paprika' })
        .expect(201);
      lurkerItemId = manual.body.item.id;

      await request(app.getHttpServer())
        .patch(`/api/v1/grocery-items/${lurkerItemId}`)
        .set(asActor())
        .send({ checked: true })
        .expect(403);
      await request(app.getHttpServer())
        .post(`/api/v1/grocery-lists/${lurkerListId}/items`)
        .set(asActor())
        .send({ name: 'Intruder Item' })
        .expect(403);
      await request(app.getHttpServer())
        .delete(`/api/v1/grocery-items/${lurkerItemId}`)
        .set(asActor())
        .expect(403);
    });
  });

  // ------------------------------------------------- C: slot isolation + picker
  describe('C — planner slot isolation & picker categories', () => {
    const ISO_WEEK = '2027-01-04';
    const ISO_TUE = '2027-01-05';
    let isoPlanId = '';

    beforeAll(async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/meal-plans')
        .set(asActor())
        .send({ weekStart: ISO_WEEK })
        .expect(201);
      isoPlanId = res.body.id as string;
    });

    it('keeps breakfast, lunch and dinner on the same day independent (FR-5.3)', async () => {
      const save = (slot: string, recipeId: string) =>
        request(app.getHttpServer())
          .put(`/api/v1/meal-plans/${isoPlanId}/entries`)
          .set(asActor())
          .send({ date: ISO_TUE, slot, recipeId, servings: 2 })
          .expect(200);

      await save('BREAKFAST', recipeA);
      await save('LUNCH', recipeB);
      await save('DINNER', recipeA);

      const res = await request(app.getHttpServer())
        .get(`/api/v1/meal-plans?weekStart=${ISO_WEEK}`)
        .set(asActor())
        .expect(200);
      const tue = (res.body.entries as EntryShape[]).filter((entry) => entry.date === ISO_TUE);
      expect(tue).toHaveLength(3);
      expect(tue.find((entry) => entry.slot === 'BREAKFAST')?.recipeId).toBe(recipeA);
      expect(tue.find((entry) => entry.slot === 'LUNCH')?.recipeId).toBe(recipeB);
      expect(tue.find((entry) => entry.slot === 'DINNER')?.recipeId).toBe(recipeA);

      // Replacing lunch with another recipe must not touch breakfast or dinner.
      await save('LUNCH', recipeA);
      const after = await request(app.getHttpServer())
        .get(`/api/v1/meal-plans?weekStart=${ISO_WEEK}`)
        .set(asActor())
        .expect(200);
      const tueAfter = (after.body.entries as EntryShape[]).filter((entry) => entry.date === ISO_TUE);
      expect(tueAfter).toHaveLength(3);
      expect(tueAfter.find((entry) => entry.slot === 'BREAKFAST')?.id).toBe(
        tue.find((entry) => entry.slot === 'BREAKFAST')?.id,
      );
      expect(tueAfter.find((entry) => entry.slot === 'DINNER')?.id).toBe(
        tue.find((entry) => entry.slot === 'DINNER')?.id,
      );
      expect(tueAfter.find((entry) => entry.slot === 'LUNCH')?.recipeId).toBe(recipeA);
    });

    it('returns each entry recipe category so the picker can follow the slot', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/meal-plans?weekStart=${ISO_WEEK}`)
        .set(asActor())
        .expect(200);
      for (const entry of res.body.entries as EntryShape[]) {
        expect(entry.recipe.category).toMatchObject({
          name: expect.any(String),
          slug: expect.any(String),
        });
      }
    });

    it('GET /search?category=breakfast only returns breakfast recipes (show-all toggle off)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/search?category=breakfast&limit=20')
        .expect(200);
      expect(res.body.items.length).toBeGreaterThan(0);
      for (const item of res.body.items as { category: { slug: string } }[]) {
        expect(item.category.slug).toBe('breakfast');
      }
      expect(res.body.meta.total).toBeGreaterThanOrEqual(res.body.items.length);
    });

    it('category filter still applies when searching with q', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/search?q=paneer&category=dinner&limit=20')
        .expect(200);
      expect(res.body.items.length).toBeGreaterThan(0);
      const items = res.body.items as { title: string; category: { slug: string } }[];
      for (const item of items) {
        expect(item.category.slug).toBe('dinner');
      }
      // Search also matches ingredient names (e.g. Malai Kofta uses paneer), so
      // assert at least one result is a paneer-titled dinner rather than all.
      expect(items.some((item) => item.title.toLowerCase().includes('paneer'))).toBe(true);
    });

    it('unfiltered search mixes categories ("Show all recipes")', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/search?limit=20').expect(200);
      const categories = new Set(
        (res.body.items as { category: { slug: string } }[]).map((item) => item.category.slug),
      );
      expect(categories.size).toBeGreaterThan(1);
    });
  });

  // ------------------------------------------------- seeded demo plan variety
  describe('C — seeded demo plans are varied and slot-correct', () => {
    const SLOT_CATEGORY: Record<string, string> = {
      BREAKFAST: 'breakfast',
      LUNCH: 'lunch',
      DINNER: 'dinner',
    };

    async function demoEntries(username: string): Promise<EntryShape[]> {
      // rajgupta is the pre-existing primary demo account (not created by
      // seed.mjs), so its password is not managed by the seed — read its seeded
      // plan straight from the database. Seed-managed cooks go through the API.
      if (username === 'rajgupta') {
        const prisma = app.get(PrismaService);
        const user = await prisma.user.findUniqueOrThrow({
          where: { username },
          select: { id: true },
        });
        const plan = await prisma.mealPlan.findFirst({
          where: { userId: user.id },
          orderBy: { weekStart: 'desc' },
        });
        expect(plan).not.toBeNull();
        const entries = await prisma.mealEntry.findMany({
          where: { mealPlanId: plan!.id },
          include: {
            recipe: {
              select: {
                id: true,
                title: true,
                slug: true,
                category: { select: { name: true, slug: true } },
              },
            },
          },
        });
        return entries.map((entry) => ({
          id: entry.id,
          date: entry.date.toISOString().slice(0, 10),
          slot: entry.slot,
          recipeId: entry.recipeId,
          servings: entry.servings,
          completed: entry.completed,
          recipe: entry.recipe,
        }));
      }
      const login = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ emailOrUsername: username, password: 'Demo1234!' })
        .expect(200);
      const token = login.body.accessToken as string;
      const history = await request(app.getHttpServer())
        .get('/api/v1/meal-plans')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(history.body.items.length).toBeGreaterThan(0);
      const weekStart = history.body.items[0].weekStart as string;
      const plan = await request(app.getHttpServer())
        .get(`/api/v1/meal-plans?weekStart=${weekStart}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      return plan.body.entries as EntryShape[];
    }

    for (const username of ['rajgupta', 'demo_chef', 'demo_baker', 'demo_grill']) {
      it(`${username} has a full, varied week with slot-appropriate categories`, async () => {
        const entries = await demoEntries(username);
        expect(entries.length).toBeGreaterThanOrEqual(21);

        const days = new Set(entries.map((entry) => entry.date));
        expect(days.size).toBe(7);
        for (const day of days) {
          const slots = entries.filter((entry) => entry.date === day).map((entry) => entry.slot);
          expect(new Set(slots)).toEqual(new Set(['BREAKFAST', 'LUNCH', 'DINNER']));
          expect(slots).toHaveLength(3);
        }

        for (const entry of entries) {
          expect(entry.recipe.category.slug).toBe(SLOT_CATEGORY[entry.slot]);
          expect(entry.servings).toBeGreaterThanOrEqual(1);
        }

        // No dish repeats across the whole week (so never on adjacent days either).
        const recipeIds = entries.map((entry) => entry.recipeId);
        expect(new Set(recipeIds).size).toBe(recipeIds.length);
      });
    }
  });
});
