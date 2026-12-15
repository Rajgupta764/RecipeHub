import { existsSync } from 'node:fs';
import { join } from 'node:path';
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

/** Valid 1×1 PNG for the attempt upload. */
const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

interface CommentShape {
  id: string;
  body: string;
  deleted: boolean;
  parentId: string | null;
  author: { username: string };
  replyCount?: number;
  replies?: CommentShape[];
}

describe('Social (e2e)', () => {
  let app: INestApplication<App>;
  let authorToken = '';
  let actorToken = '';
  let lurkerToken = '';
  let authorId = '';
  let categoryId = '';
  let cuisineId = '';

  const stamp = Date.now();
  const author = {
    name: 'Social Author',
    username: `e2e_soc_a_${stamp}`,
    email: `e2e_soc_a_${stamp}@example.com`,
    password: 'passw0rd123',
  };
  const actor = {
    name: 'Social Actor',
    username: `e2e_soc_b_${stamp}`,
    email: `e2e_soc_b_${stamp}@example.com`,
    password: 'passw0rd123',
  };
  const lurker = {
    name: 'Social Lurker',
    username: `e2e_soc_c_${stamp}`,
    email: `e2e_soc_c_${stamp}@example.com`,
    password: 'passw0rd123',
  };

  // Fixtures.
  let publicId = '';
  let publicSlug = '';
  let privateId = '';
  let cTopByAuthor = '';
  let cTopByActor = '';
  let cReply = '';
  let cToDelete = '';

  const asUser = (token: string) => ({ Authorization: `Bearer ${token}` });
  const asAuthor = () => asUser(authorToken);
  const asActor = () => asUser(actorToken);

  function steps() {
    return [{ text: 'Mix everything together.' }, { text: 'Cook until done.' }];
  }

  async function register(creds: { name: string; username: string; email: string; password: string }) {
    const res = await request(app.getHttpServer()).post('/api/v1/auth/register').send(creds).expect(201);
    return { token: res.body.accessToken as string, id: res.body.user.id as string };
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
    cuisineId = catalog.body.cuisines.find((c: { slug: string }) => c.slug === 'indian').id;

    const a = await register(author);
    authorToken = a.token;
    authorId = a.id;
    const b = await register(actor);
    actorToken = b.token;
    const c = await register(lurker);
    lurkerToken = c.token;

    const create = (token: string, body: Record<string, unknown>) =>
      request(app.getHttpServer())
        .post('/api/v1/recipes')
        .set(asUser(token))
        .send({
          prepTimeMin: 10,
          cookTimeMin: 10,
          servings: 2,
          categoryId,
          cuisineId,
          ingredients: [{ name: 'Potato', quantity: 1, unit: 'piece' }],
          instructions: steps(),
          ...body,
        })
        .expect(201);

    const pub = await create(authorToken, {
      title: 'E2E Social Public Dal',
      description: 'A public recipe for social tests.',
    });
    publicId = pub.body.id;
    publicSlug = pub.body.slug;

    const priv = await create(authorToken, {
      title: 'E2E Social Private Stew',
      description: 'A private recipe for social tests.',
      visibility: 'PRIVATE',
    });
    privateId = priv.body.id;

    // B follows A — feed fixture (D5).
    await request(app.getHttpServer())
      .post(`/api/v1/users/${authorId}/follow`)
      .set(asActor())
      .expect(200);
  });

  afterAll(async () => {
    const prisma = app.get(PrismaService);
    for (const u of [author, actor, lurker]) {
      const user = await prisma.user.findUnique({
        where: { username: u.username },
        select: { id: true },
      });
      if (user) {
        await prisma.recipe.deleteMany({ where: { userId: user.id } });
        await prisma.user.deleteMany({ where: { id: user.id } });
      }
    }
    await app?.close();
  });

  // ------------------------------------------------------------------- D1
  describe('likes (D1)', () => {
    it('like → 200 {liked, likeCount}; duplicate stays idempotent', async () => {
      const first = await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/like`)
        .set(asActor())
        .expect(200);
      expect(first.body).toEqual({ liked: true, likeCount: 1 });

      const again = await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/like`)
        .set(asActor())
        .expect(200);
      expect(again.body).toEqual({ liked: true, likeCount: 1 });
    });

    it('detail echoes viewerHasLiked for the liker, omits it for guests', async () => {
      const asB = await request(app.getHttpServer())
        .get(`/api/v1/recipes/${publicSlug}`)
        .set(asActor())
        .expect(200);
      expect(asB.body.viewerHasLiked).toBe(true);

      const guest = await request(app.getHttpServer())
        .get(`/api/v1/recipes/${publicSlug}`)
        .expect(200);
      expect(guest.body.viewerHasLiked).toBeUndefined();
    });

    it('unlike decrements; a second unlike is a no-op', async () => {
      const first = await request(app.getHttpServer())
        .delete(`/api/v1/recipes/${publicId}/like`)
        .set(asActor())
        .expect(200);
      expect(first.body).toEqual({ liked: false, likeCount: 0 });

      const again = await request(app.getHttpServer())
        .delete(`/api/v1/recipes/${publicId}/like`)
        .set(asActor())
        .expect(200);
      expect(again.body).toEqual({ liked: false, likeCount: 0 });

      // Re-like for later tests (DoD expects a like).
      await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/like`)
        .set(asActor())
        .expect(200);
    });

    it('anonymous → 401; private recipe → 404', async () => {
      await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/like`)
        .expect(401);
      await request(app.getHttpServer())
        .post(`/api/v1/recipes/${privateId}/like`)
        .set(asActor())
        .expect(404);
    });
  });

  // ------------------------------------------------------------------- D4
  describe('favorites (D4)', () => {
    it('favorite is an idempotent toggle with a live counter', async () => {
      const first = await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/favorite`)
        .set(asActor())
        .expect(200);
      expect(first.body).toEqual({ favorited: true, favoriteCount: 1 });

      const again = await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/favorite`)
        .set(asActor())
        .expect(200);
      expect(again.body).toEqual({ favorited: true, favoriteCount: 1 });
    });

    it('GET /users/me/favorites lists the saved recipe', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/users/me/favorites')
        .set(asActor())
        .expect(200);
      expect(res.body.items.map((r: { id: string }) => r.id)).toContain(publicId);
      expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
    });

    it('unfavorite removes it from the list; guests → 401', async () => {
      await request(app.getHttpServer())
        .delete(`/api/v1/recipes/${publicId}/favorite`)
        .set(asActor())
        .expect(200);

      const res = await request(app.getHttpServer())
        .get('/api/v1/users/me/favorites')
        .set(asActor())
        .expect(200);
      expect(res.body.items.map((r: { id: string }) => r.id)).not.toContain(publicId);

      await request(app.getHttpServer()).get('/api/v1/users/me/favorites').expect(401);
    });
  });

  // ------------------------------------------------------------------- D3
  describe('ratings (D3)', () => {
    it('first rating → 200 with raw avg and count; viewerRating echoed', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/ratings`)
        .set(asActor())
        .send({ stars: 5, review: 'Weeknight winner.' })
        .expect(200);
      expect(res.body).toEqual({ viewerRating: 5, ratingAvg: 5, ratingCount: 1 });

      const detail = await request(app.getHttpServer())
        .get(`/api/v1/recipes/${publicSlug}`)
        .set(asActor())
        .expect(200);
      expect(detail.body.viewerRating).toBe(5);
      expect(detail.body.ratingAvg).toBe(5);
      expect(detail.body.ratingCount).toBe(1);
    });

    it('re-rating updates the row instead of duplicating', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/ratings`)
        .set(asActor())
        .send({ stars: 3 })
        .expect(200);
      expect(res.body).toEqual({ viewerRating: 3, ratingAvg: 3, ratingCount: 1 });
    });

    it('rejects stars outside 1–5 and non-integers → 422', async () => {
      await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/ratings`)
        .set(asActor())
        .send({ stars: 6 })
        .expect(422);
      await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/ratings`)
        .set(asActor())
        .send({ stars: 0 })
        .expect(422);
      await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/ratings`)
        .set(asActor())
        .send({ stars: 4.5 })
        .expect(422);
    });
  });

  // ------------------------------------------------------------------- D2
  describe('comments (D2)', () => {
    it('author and actor comment; listing is newest-first with reply counts', async () => {
      const cA = await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/comments`)
        .set(asAuthor())
        .send({ body: "My grandmother's version used cumin." })
        .expect(201);
      cTopByAuthor = cA.body.id;
      expect(cA.body.author.username).toBe(author.username);

      const cB = await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/comments`)
        .set(asActor())
        .send({ body: 'Made this tonight!' })
        .expect(201);
      cTopByActor = cB.body.id;

      const list = await request(app.getHttpServer())
        .get(`/api/v1/recipes/${publicId}/comments`)
        .expect(200);
      expect(list.body.items.map((c: CommentShape) => c.body)).toEqual([
        'Made this tonight!',
        "My grandmother's version used cumin.",
      ]);
      expect(list.body.items.every((c: CommentShape) => c.replyCount === 0)).toBe(true);
    });

    it('one-level reply attaches to a top-level comment on the same recipe', async () => {
      const reply = await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/comments`)
        .set(asActor())
        .send({ body: 'Trying this weekend.', parentId: cTopByAuthor })
        .expect(201);
      cReply = reply.body.id;
      expect(reply.body.parentId).toBe(cTopByAuthor);

      const list = await request(app.getHttpServer())
        .get(`/api/v1/recipes/${publicId}/comments`)
        .expect(200);
      const parent = list.body.items.find((c: CommentShape) => c.id === cTopByAuthor);
      expect(parent.replyCount).toBe(1);
      expect(parent.replies.map((r: CommentShape) => r.body)).toEqual(['Trying this weekend.']);
    });

    it('rejects nested replies, cross-recipe parents and bad uuids', async () => {
      await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/comments`)
        .set(asActor())
        .send({ body: 'nested', parentId: cReply })
        .expect(400);

      const other = await request(app.getHttpServer())
        .post(`/api/v1/recipes`)
        .set(asAuthor())
        .send({
          title: 'E2E Social Other Recipe',
          description: 'For cross-recipe comment checks.',
          prepTimeMin: 5,
          cookTimeMin: 5,
          servings: 2,
          categoryId,
          cuisineId,
          ingredients: [{ name: 'Rice', quantity: 1, unit: 'cup' }],
          instructions: steps(),
        })
        .expect(201);
      await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/comments`)
        .set(asActor())
        .send({ body: 'wrong recipe', parentId: other.body.id })
        .expect(400);
      await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/comments`)
        .set(asActor())
        .send({ body: 'bad uuid', parentId: 'not-a-uuid' })
        .expect(422);
    });

    it('validation: empty/oversized bodies and unknown keys → 422', async () => {
      await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/comments`)
        .set(asActor())
        .send({ body: '' })
        .expect(422);
      await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/comments`)
        .set(asActor())
        .send({ body: 'x'.repeat(1001) })
        .expect(422);
      await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/comments`)
        .set(asActor())
        .send({ body: 'ok', bogus: 1 })
        .expect(422);
    });

    it('owner edits; a stranger gets 403', async () => {
      const forbidden = await request(app.getHttpServer())
        .patch(`/api/v1/comments/${cTopByActor}`)
        .set(asAuthor())
        .send({ body: 'Editing someone else' })
        .expect(403);

      const edited = await request(app.getHttpServer())
        .patch(`/api/v1/comments/${cTopByActor}`)
        .set(asActor())
        .send({ body: 'Made this tonight — twice!' })
        .expect(200);
      expect(edited.body.body).toBe('Made this tonight — twice!');
      void forbidden;
    });

    it('soft delete → tombstone "[deleted]", still listed, commentCount drops', async () => {
      const doomed = await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/comments`)
        .set(asActor())
        .send({ body: 'Delete me please.' })
        .expect(201);
      cToDelete = doomed.body.id;

      const before = await request(app.getHttpServer())
        .get(`/api/v1/recipes/${publicSlug}`)
        .expect(200);
      const countBefore = before.body.commentCount as number;

      await request(app.getHttpServer())
        .delete(`/api/v1/comments/${cToDelete}`)
        .set(asAuthor())
        .expect(403);
      await request(app.getHttpServer())
        .delete(`/api/v1/comments/${cToDelete}`)
        .set(asActor())
        .expect(204);

      const list = await request(app.getHttpServer())
        .get(`/api/v1/recipes/${publicId}/comments`)
        .expect(200);
      const tomb = list.body.items.find((c: CommentShape) => c.id === cToDelete);
      expect(tomb).toBeDefined();
      expect(tomb.body).toBe('[deleted]');
      expect(tomb.deleted).toBe(true);

      const after = await request(app.getHttpServer())
        .get(`/api/v1/recipes/${publicSlug}`)
        .expect(200);
      expect(after.body.commentCount).toBe(countBefore - 1);
    });
  });

  // ------------------------------------------------------------------- D5
  describe('following feed (D5)', () => {
    it('shows public recipes from followed cooks, newest first, no dupes', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/feed/following')
        .set(asActor())
        .expect(200);
      const ids = res.body.items.map((r: { id: string }) => r.id);
      expect(ids).toContain(publicId);
      expect(ids).not.toContain(privateId);
      expect(new Set(ids).size).toBe(ids.length);

      const times = res.body.items.map((r: { createdAt: string }) => Date.parse(r.createdAt));
      expect(times).toEqual([...times].sort((a, b) => b - a));
    });

    it('following nobody → empty page; anonymous → 401', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/feed/following')
        .set(asUser(lurkerToken))
        .expect(200);
      expect(res.body.items).toEqual([]);
      expect(res.body.meta.total).toBe(0);

      await request(app.getHttpServer()).get('/api/v1/feed/following').expect(401);
    });
  });

  // ------------------------------------------------------------------- D6
  describe('I Tried This Recipe (D6)', () => {
    let attemptId = '';
    let attemptFile = '';

    it('accepts a multipart photo + note → 201 with author and date', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/attempts`)
        .set(asActor())
        .field('note', 'Doubled the chilli.')
        .attach('file', PNG_1PX, { filename: 'attempt.png', contentType: 'image/png' })
        .expect(201);
      expect(res.body.imageUrl).toMatch(/^\/uploads\/attempts\/.+\.png$/);
      expect(res.body.note).toBe('Doubled the chilli.');
      expect(res.body.author.username).toBe(actor.username);
      expect(res.body.createdAt).toBeTruthy();
      attemptId = res.body.id;
      attemptFile = join(process.cwd(), res.body.imageUrl);
      expect(existsSync(attemptFile)).toBe(true);
    });

    it('appears in the recipe gallery list', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/recipes/${publicId}/attempts`)
        .expect(200);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0].id).toBe(attemptId);
    });

    it('rejects non-image files and oversized notes → 400', async () => {
      await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/attempts`)
        .set(asActor())
        .attach('file', Buffer.from('nope'), { filename: 'x.gif', contentType: 'image/gif' })
        .expect(400);
      await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/attempts`)
        .set(asActor())
        .field('note', 'n'.repeat(501))
        .attach('file', PNG_1PX, { filename: 'a.png', contentType: 'image/png' })
        .expect(400);
      await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/attempts`)
        .set(asActor())
        .expect(400);
    });

    it('only the attempt author can delete it (photo removed too)', async () => {
      await request(app.getHttpServer())
        .delete(`/api/v1/attempts/${attemptId}`)
        .set(asAuthor())
        .expect(403);

      await request(app.getHttpServer())
        .delete(`/api/v1/attempts/${attemptId}`)
        .set(asActor())
        .expect(204);
      expect(existsSync(attemptFile)).toBe(false);

      const res = await request(app.getHttpServer())
        .get(`/api/v1/recipes/${publicId}/attempts`)
        .expect(200);
      expect(res.body.items).toHaveLength(0);
    });

    it('profile Attempts tab lists a cook\'s public attempts (DESIGN §5.6)', async () => {
      await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/attempts`)
        .set(asActor())
        .field('note', 'Second batch.')
        .attach('file', PNG_1PX, { filename: 'again.png', contentType: 'image/png' })
        .expect(201);

      const res = await request(app.getHttpServer())
        .get(`/api/v1/users/${actor.username}/attempts`)
        .expect(200);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0].recipe.slug).toBe(publicSlug);
      expect(res.body.items[0].note).toBe('Second batch.');
    });
  });

  // ------------------------------------------------------------------- D8
  describe('reports (D8)', () => {
    it('one report per user per target; duplicates → 409; reporter never disclosed', async () => {
      const first = await request(app.getHttpServer())
        .post('/api/v1/reports')
        .set(asActor())
        .send({ targetType: 'RECIPE', targetId: publicId, reason: 'Copied from a blog.' })
        .expect(201);
      expect(first.body).toEqual({ reported: true });
      expect(first.body).not.toHaveProperty('reporterId');
      expect(JSON.stringify(first.body)).not.toContain(actor.username);

      await request(app.getHttpServer())
        .post('/api/v1/reports')
        .set(asActor())
        .send({ targetType: 'RECIPE', targetId: publicId, reason: 'Spam again.' })
        .expect(409);
    });

    it('comments are reportable; validation and unknown targets fail', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/reports')
        .set(asActor())
        .send({ targetType: 'COMMENT', targetId: cTopByAuthor, reason: 'Rude.' })
        .expect(201);

      await request(app.getHttpServer())
        .post('/api/v1/reports')
        .set(asActor())
        .send({ targetType: 'USER', targetId: publicId, reason: 'Nope.' })
        .expect(422);
      await request(app.getHttpServer())
        .post('/api/v1/reports')
        .set(asActor())
        .send({ targetType: 'RECIPE', targetId: 'ffffffff-ffff-ffff-ffff-ffffffffffff', reason: 'Ghost.' })
        .expect(404);
      await request(app.getHttpServer())
        .post('/api/v1/reports')
        .expect(401);
    });
  });

  // ------------------------------------------------- profile recipes tab
  describe('profile recipes (DESIGN §5.6)', () => {
    it('lists a cook\'s public recipes only; unknown cook → 404', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/users/${author.username}/recipes`)
        .expect(200);
      const ids = res.body.items.map((r: { id: string }) => r.id);
      expect(ids).toContain(publicId);
      expect(ids).not.toContain(privateId);

      const other = await request(app.getHttpServer())
        .get(`/api/v1/users/${actor.username}/recipes`)
        .expect(200);
      expect(other.body.items.map((r: { id: string }) => r.id)).not.toContain(publicId);

      await request(app.getHttpServer())
        .get('/api/v1/users/no_such_cook_42/recipes')
        .expect(404);
    });
  });

  // ----------------------------------------------------------------- DoD
  describe('DoD: counters + author activity', () => {
    it('B likes, comments and rates A\'s recipe → counters update on detail', async () => {
      // Like (1) — from the likes suite; comments: A's top + B's reply + B's top (tombstoned).
      const detail = await request(app.getHttpServer())
        .get(`/api/v1/recipes/${publicSlug}`)
        .set(asAuthor())
        .expect(200);
      expect(detail.body.likeCount).toBe(1);
      expect(detail.body.ratingCount).toBe(1);
      expect(detail.body.ratingAvg).toBe(3);
      // Non-deleted comments: A's top-level, B's reply, B's edited top-level → 3 live rows
      // (the tombstoned one was subtracted by its own test).
      expect(detail.body.commentCount).toBe(3);
    });

    it('A sees B\'s activity in notifications; own actions are excluded', async () => {
      // Self-like must not appear in A's own feed.
      await request(app.getHttpServer())
        .post(`/api/v1/recipes/${publicId}/like`)
        .set(asAuthor())
        .expect(200);
      const noisy = await request(app.getHttpServer())
        .get('/api/v1/notifications')
        .set(asAuthor())
        .expect(200);
      const ownLike = noisy.body.items.find(
        (n: { type: string; actor: { username: string } }) =>
          n.type === 'LIKE' && n.actor.username === author.username,
      );
      expect(ownLike).toBeUndefined();
      await request(app.getHttpServer())
        .delete(`/api/v1/recipes/${publicId}/like`)
        .set(asAuthor())
        .expect(200);

      const res = await request(app.getHttpServer())
        .get('/api/v1/notifications')
        .set(asAuthor())
        .expect(200);
      const byType = new Set(res.body.items.map((n: { type: string }) => n.type));
      expect(byType).toContain('LIKE');
      expect(byType).toContain('COMMENT');
      expect(byType).toContain('RATING');
      expect(byType).toContain('FOLLOW');
      expect(byType).toContain('ATTEMPT');

      const rating = res.body.items.find((n: { type: string }) => n.type === 'RATING');
      expect(rating.actor.username).toBe(actor.username);
      expect(rating.recipe.slug).toBe(publicSlug);
      expect(rating.stars).toBe(3);

      // B's own notifications contain nothing about A's recipe.
      const bFeed = await request(app.getHttpServer())
        .get('/api/v1/notifications')
        .set(asActor())
        .expect(200);
      expect(
        bFeed.body.items.some(
          (n: { recipe?: { slug: string } }) => n.recipe?.slug === publicSlug,
        ),
      ).toBe(false);
    });

    it('guests cannot read notifications → 401', async () => {
      await request(app.getHttpServer()).get('/api/v1/notifications').expect(401);
    });
  });
});
