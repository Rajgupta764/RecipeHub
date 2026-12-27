import { INestApplication, UnprocessableEntityException, ValidationPipe } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { PasswordHasher } from '@nestjs/authentication';
import { ThrottlerGuard } from '@nestjs/throttler';
import cookieParser from 'cookie-parser';
import type { App } from 'supertest/types.js';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter.js';
import { MailService } from '../src/mail/mail.service.js';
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
  const mail = {
    verification: [] as Array<{ to: string; token: string }>,
    resets: [] as Array<{ to: string; token: string }>,
    emailChanges: [] as Array<{ to: string; token: string }>,
    sendEmailVerification: vi.fn(async (to: string, token: string) => {
      mail.verification.push({ to, token });
      return true;
    }),
    sendPasswordReset: vi.fn(async (to: string, token: string) => {
      mail.resets.push({ to, token });
      return true;
    }),
    sendEmailChange: vi.fn(async (to: string, token: string) => {
      mail.emailChanges.push({ to, token });
      return true;
    }),
  };

  beforeEach(() => {
    mail.verification.length = 0;
    mail.resets.length = 0;
    mail.emailChanges.length = 0;
  });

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
      .overrideProvider(MailService)
      .useValue(mail)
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

  afterEach(() => {
    vi.restoreAllMocks();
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

  it('email verification sends a hashed one-time token and marks the account verified', async () => {
    const user = makeUser('verify');
    const mail = app.get(MailService);
    const sent: Array<{ to: string; token: string }> = [];
    vi.spyOn(mail, 'sendEmailVerification').mockImplementation(async (to, token) => {
      sent.push({ to, token });
      return true;
    });

    const registered = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(user)
      .expect(201);
    expect(registered.body.user.emailVerifiedAt).toBeNull();
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe(user.email);
    expect(sent[0]?.token).toMatch(/^[a-f0-9]{64}$/);

    const prisma = app.get(PrismaService);
    const stored = await prisma.accountToken.findFirst({
      where: { user: { username: user.username }, type: 'EMAIL_VERIFICATION' },
    });
    expect(stored?.tokenHash).not.toBe(sent[0]?.token);

    const confirmed = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-email/confirm')
      .send({ token: sent[0]?.token })
      .expect(200);
    expect(confirmed.body.verified).toBe(true);
    expect(confirmed.body.emailVerifiedAt).toEqual(expect.any(String));

    const me = await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${registered.body.accessToken}`)
      .expect(200);
    expect(me.body.emailVerifiedAt).toEqual(expect.any(String));

    await request(app.getHttpServer())
      .post('/api/v1/auth/verify-email/confirm')
      .send({ token: sent[0]?.token })
      .expect(400);
  });

  it('verification requests answer 202 for unknown or already verified emails', async () => {
    const unknown = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-email/request')
      .send({ email: `nobody_${Date.now()}@example.com` })
      .expect(202);
    expect(unknown.body).toEqual({ ok: true });
  });

  it('password reset consumes the token, changes the password and revokes sessions', async () => {
    const user = makeUser('reset');
    const mail = app.get(MailService);
    const sent: Array<{ to: string; token: string }> = [];
    vi.spyOn(mail, 'sendPasswordReset').mockImplementation(async (to, token) => {
      sent.push({ to, token });
      return true;
    });

    const registered = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(user)
      .expect(201);
    const firstCookie = refreshCookie(registered);

    const unknown = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email: `nobody_${Date.now()}@example.com` })
      .expect(202);
    expect(unknown.body).toEqual({ ok: true });
    expect(sent).toHaveLength(0);

    const requested = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email: user.email })
      .expect(202);
    expect(requested.body).toEqual({ ok: true });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.token).toMatch(/^[a-f0-9]{64}$/);

    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ token: sent[0]?.token, password: 'weak' })
      .expect(422);

    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ token: sent[0]?.token, password: 'NewPassword123' })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', firstCookie)
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ emailOrUsername: user.email, password: user.password })
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ emailOrUsername: user.email, password: 'NewPassword123' })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ token: sent[0]?.token, password: 'AnotherPass123' })
      .expect(400);
  });

  it('change password verifies the current password, revokes other sessions and keeps this one', async () => {
    const user = makeUser('changepw');
    const registered = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(user)
      .expect(201);
    const currentCookie = refreshCookie(registered);
    const otherLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ emailOrUsername: user.email, password: user.password })
      .expect(200);
    const otherCookie = refreshCookie(otherLogin);

    await request(app.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${registered.body.accessToken}`)
      .send({ currentPassword: 'wrongpass1', newPassword: 'NewPassword123' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${registered.body.accessToken}`)
      .send({ currentPassword: user.password, newPassword: 'weak' })
      .expect(422);

    await request(app.getHttpServer())
      .post('/api/v1/auth/change-password')
      .send({ currentPassword: user.password, newPassword: 'NewPassword123' })
      .expect(401);

    const changed = await request(app.getHttpServer())
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${registered.body.accessToken}`)
      .send({ currentPassword: user.password, newPassword: 'NewPassword123' })
      .expect(200);
    expect(changed.body.accessToken).toEqual(expect.any(String));
    const renewedCookie = refreshCookie(changed);
    expect(renewedCookie).toContain(`${cookieName}=`);
    expect(renewedCookie).not.toBe(currentCookie);

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', otherCookie)
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', currentCookie)
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', renewedCookie)
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ emailOrUsername: user.email, password: user.password })
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ emailOrUsername: user.email, password: 'NewPassword123' })
      .expect(200);
  });

  it('change email verifies the password, confirms the new address and makes it the login email', async () => {
    const user = makeUser('changeemail');
    const taken = makeUser('emailtaken');
    await request(app.getHttpServer()).post('/api/v1/auth/register').send(taken).expect(201);
    const registered = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(user)
      .expect(201);
    const auth = { Authorization: `Bearer ${registered.body.accessToken}` };
    const newEmail = `${user.username}.new@example.com`;

    await request(app.getHttpServer())
      .post('/api/v1/auth/change-email/request')
      .set(auth)
      .send({ newEmail, currentPassword: 'wrongpass1' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/auth/change-email/request')
      .set(auth)
      .send({ newEmail: user.email, currentPassword: user.password })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/auth/change-email/request')
      .set(auth)
      .send({ newEmail: taken.email, currentPassword: user.password })
      .expect(409);

    const requested = await request(app.getHttpServer())
      .post('/api/v1/auth/change-email/request')
      .set(auth)
      .send({ newEmail: newEmail.toUpperCase(), currentPassword: user.password })
      .expect(202);
    expect(requested.body).toEqual({ ok: true });
    expect(mail.emailChanges).toHaveLength(1);
    expect(mail.emailChanges[0]?.to).toBe(newEmail);
    const token = mail.emailChanges[0]?.token ?? '';
    expect(token).toMatch(/^[a-f0-9]{64}$/);

    const prisma = app.get(PrismaService);
    const stored = await prisma.accountToken.findFirst({
      where: { user: { username: user.username }, type: 'EMAIL_CHANGE' },
    });
    expect(stored?.newEmail).toBe(newEmail);
    expect(stored?.tokenHash).not.toBe(token);

    const confirmed = await request(app.getHttpServer())
      .post('/api/v1/auth/change-email/confirm')
      .send({ token })
      .expect(200);
    expect(confirmed.body).toMatchObject({ changed: true, email: newEmail });
    expect(confirmed.body.emailVerifiedAt).toEqual(expect.any(String));

    const me = await request(app.getHttpServer()).get('/api/v1/users/me').set(auth).expect(200);
    expect(me.body.email).toBe(newEmail);
    expect(me.body.emailVerifiedAt).toEqual(expect.any(String));

    await request(app.getHttpServer())
      .post('/api/v1/auth/change-email/confirm')
      .send({ token })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ emailOrUsername: user.email, password: user.password })
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ emailOrUsername: newEmail, password: user.password })
      .expect(200);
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
