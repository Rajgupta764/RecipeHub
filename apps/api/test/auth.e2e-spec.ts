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

const cookieName = 'recipehub_refresh';

function refreshCookie(res: { headers: Record<string, unknown> }): string {
  const header = (res.headers['set-cookie'] as string[] | undefined)?.find((c) =>
    c.startsWith(`${cookieName}=`),
  );
  return header ? header.split(';')[0] : '';
}

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  const createdUsernames: string[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      // Auth routes throttle at 10/min; tests would trip it.
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      // Default scrypt costs ~0.3s and 128 MiB per hash.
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
          new UnprocessableEntityException(
            errors.flatMap((e) => Object.values(e.constraints ?? {})),
          ),
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    const prisma = app.get(PrismaService);
    await prisma.user.deleteMany({ where: { username: { in: createdUsernames } } });
    await app?.close();
  });

  function makeUser(tag: string): { name: string; username: string; email: string; password: string } {
    const username = `e2e_${tag}_${Date.now()}`;
    createdUsernames.push(username);
    return {
      name: 'E2E User',
      username,
      email: `${username}@example.com`,
      password: 'passw0rd123',
    };
  }

  it('register → 201 with access token, refresh cookie, no passwordHash', async () => {
    const user = makeUser('register');
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(user)
      .expect(201);

    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ username: user.username, email: user.email });
    expect(res.body.user).not.toHaveProperty('passwordHash');
    expect(refreshCookie(res)).toContain(`${cookieName}=`);
  });

  it('duplicate email/username → 409', async () => {
    const user = makeUser('dup');
    await request(app.getHttpServer()).post('/api/v1/auth/register').send(user).expect(201);

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(user)
      .expect(409);

    expect(res.body.message).toMatch(/already/);
  });

  it('weak password → 422 with a clear message', async () => {
    const user = makeUser('weak');
    user.password = 'short';

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(user)
      .expect(422);

    expect(Array.isArray(res.body.message)).toBe(true);
  });

  it('login → 200; wrong password → 401 with the same message as unknown user', async () => {
    const user = makeUser('login');
    await request(app.getHttpServer()).post('/api/v1/auth/register').send(user).expect(201);

    const ok = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ emailOrUsername: user.email, password: user.password })
      .expect(200);
    expect(ok.body.accessToken).toEqual(expect.any(String));
    expect(refreshCookie(ok)).toContain(`${cookieName}=`);

    const wrongPassword = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ emailOrUsername: user.email, password: 'wrongpass1' })
      .expect(401);

    const unknown = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ emailOrUsername: `nobody_${Date.now()}@example.com`, password: 'wrongpass1' })
      .expect(401);

    expect(wrongPassword.body.message).toBe(unknown.body.message);
  });

  it('signs in through the real route and calls a protected one', async () => {
    const user = makeUser('protected');
    await request(app.getHttpServer()).post('/api/v1/auth/register').send(user).expect(201);

    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ emailOrUsername: user.username, password: user.password })
      .expect(200);

    const me = await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);

    expect(me.body).toMatchObject({ username: user.username, email: user.email });
    expect(me.body).not.toHaveProperty('passwordHash');

    // No credentials → 401 from the global guard.
    await request(app.getHttpServer()).get('/api/v1/users/me').expect(401);
  });

  it('refresh rotates the cookie; replaying the old token → 401 and kills the family', async () => {
    const user = makeUser('refresh');
    await request(app.getHttpServer()).post('/api/v1/auth/register').send(user).expect(201);
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ emailOrUsername: user.email, password: user.password })
      .expect(200);
    const first = refreshCookie(login);

    const refreshed = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', first)
      .expect(200);

    expect(refreshed.body.accessToken).toEqual(expect.any(String));
    const second = refreshCookie(refreshed);
    expect(second).toContain(`${cookieName}=`);
    expect(second).not.toBe(first);

    // Reuse detection: the spent token 401s and revokes the family…
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', first)
      .expect(401);

    // …so the successor dies too.
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', second)
      .expect(401);

    // No cookie at all → 401.
    await request(app.getHttpServer()).post('/api/v1/auth/refresh').expect(401);
  });

  it('logout revokes the refresh token → later refresh is 401', async () => {
    const user = makeUser('logout');
    await request(app.getHttpServer()).post('/api/v1/auth/register').send(user).expect(201);
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ emailOrUsername: user.email, password: user.password })
      .expect(200);
    const cookie = refreshCookie(login);

    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Cookie', cookie)
      .expect(204);

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookie)
      .expect(401);
  });

  it('follow flow: follow, idempotent double-follow, self-follow 400, unfollow', async () => {
    const alice = makeUser('alice');
    const bob = makeUser('bob');
    await request(app.getHttpServer()).post('/api/v1/auth/register').send(alice).expect(201);
    await request(app.getHttpServer()).post('/api/v1/auth/register').send(bob).expect(201);

    const bobLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ emailOrUsername: bob.email, password: bob.password })
      .expect(200);

    const aliceProfile = await request(app.getHttpServer())
      .get(`/api/v1/users/${alice.username}`)
      .expect(200);
    expect(aliceProfile.body.email).toBeUndefined();

    const follow = await request(app.getHttpServer())
      .post(`/api/v1/users/${aliceProfile.body.id}/follow`)
      .set('Authorization', `Bearer ${bobLogin.body.accessToken}`)
      .expect(200);
    expect(follow.body).toEqual({ following: true, followersCount: 1 });

    const again = await request(app.getHttpServer())
      .post(`/api/v1/users/${aliceProfile.body.id}/follow`)
      .set('Authorization', `Bearer ${bobLogin.body.accessToken}`)
      .expect(200);
    expect(again.body).toEqual({ following: true, followersCount: 1 });

    const self = await request(app.getHttpServer())
      .post(`/api/v1/users/${bobLogin.body.user.id}/follow`)
      .set('Authorization', `Bearer ${bobLogin.body.accessToken}`)
      .expect(400);
    expect(self.body.message).toMatch(/yourself/);

    const unfollow = await request(app.getHttpServer())
      .delete(`/api/v1/users/${aliceProfile.body.id}/follow`)
      .set('Authorization', `Bearer ${bobLogin.body.accessToken}`)
      .expect(200);
    expect(unfollow.body).toEqual({ following: false, followersCount: 0 });
  });
});
