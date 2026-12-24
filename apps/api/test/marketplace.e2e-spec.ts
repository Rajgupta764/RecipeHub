import { existsSync, unlinkSync } from 'node:fs';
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

/** FEATURES P9 — cloud kitchen marketplace: browse, COD order, status machine. */
describe('Cloud Kitchen Marketplace (e2e)', () => {
  let app: INestApplication<App>;
  let ownerToken = ''; // demo_chef — owns Spice Route Kitchen (seeded)
  let bakerToken = ''; // demo_baker — owns Mira's Bake House (seeded)
  let adminToken = ''; // demo_admin — platform admin (seeded)
  let custToken = '';
  let otherToken = '';
  const stamp = Date.now();
  const createdDishIds: string[] = [];
  const customers = {
    cust: {
      name: 'Market Customer',
      username: `e2e_mkt_${stamp}`,
      email: `e2e_mkt_${stamp}@example.com`,
      password: 'passw0rd123',
    },
    other: {
      name: 'Market Lurker',
      username: `e2e_mkt2_${stamp}`,
      email: `e2e_mkt2_${stamp}@example.com`,
      password: 'passw0rd123',
    },
  };
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });
  const ADDRESS = {
    fullName: 'Market Customer',
    phone: '9876543210',
    pincode: '560034',
    line1: 'Flat 4B, Sunrise Residency',
    line2: 'Koramangala 5th Block',
    landmark: 'Near Sony World',
    city: 'Bengaluru',
    state: 'Karnataka',
  };
  const ADDRESS_TEXT =
    'Flat 4B, Sunrise Residency, Koramangala 5th Block, Near Sony World, Bengaluru, Karnataka 560034';
  const SPICE_KITCHEN_ID = 'seed_kitchen_spice';

  function orderBody(overrides: Record<string, unknown> = {}) {
    return {
      kitchenId: SPICE_KITCHEN_ID,
      items: [
        { dishId: 'seed_dish_spice_paneer', quantity: 1 },
        { dishId: 'seed_dish_spice_paratha', quantity: 2 },
      ],
      ...ADDRESS,
      note: 'Extra chutney',
      ...overrides,
    };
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

    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ emailOrUsername: 'demo_chef', password: 'Demo1234!' })
      .expect(200);
    ownerToken = login.body.accessToken;

    const loginBaker = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ emailOrUsername: 'demo_baker', password: 'Demo1234!' })
      .expect(200);
    bakerToken = loginBaker.body.accessToken;

    const loginAdmin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ emailOrUsername: 'demo_admin', password: 'Demo1234!' })
      .expect(200);
    adminToken = loginAdmin.body.accessToken;

    const regCust = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(customers.cust)
      .expect(201);
    custToken = regCust.body.accessToken;

    const regOther = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(customers.other)
      .expect(201);
    otherToken = regOther.body.accessToken;
  });

  afterAll(async () => {
    const prisma = app.get(PrismaService);
    if (createdDishIds.length > 0) {
      await prisma.dish.deleteMany({ where: { id: { in: createdDishIds } } });
    }
    await prisma.kitchen.updateMany({
      where: { id: SPICE_KITCHEN_ID },
      data: { isOpen: true },
    });
    await prisma.user.deleteMany({
      where: { username: { in: [customers.cust.username, customers.other.username] } },
    });
    await prisma.dish.updateMany({
      where: { id: { in: ['seed_dish_spice_paneer', 'seed_dish_spice_paratha'] } },
      data: { flaggedForReview: false, flagReason: null, flaggedAt: null },
    });
    await app?.close();
  });

  describe('browse (public)', () => {
    it('lists the seeded kitchens with dish counts and starting prices', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/kitchens').expect(200);
      expect(Array.isArray(res.body)).toBe(true);

      const spice = res.body.find((k: { slug: string }) => k.slug === 'spice-route-kitchen');
      expect(spice).toMatchObject({
        id: SPICE_KITCHEN_ID,
        name: 'Spice Route Kitchen',
        area: 'Koramangala',
        isOpen: true,
        dishCount: 6,
        minPriceCents: 7900,
      });
      expect(spice.owner.username).toBe('demo_chef');

      const bake = res.body.find((k: { slug: string }) => k.slug === 'miras-bake-house');
      expect(bake).toMatchObject({ dishCount: 5, owner: { username: 'demo_baker' } });
    });

    it('returns one kitchen with its available menu', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/kitchens/spice-route-kitchen')
        .expect(200);
      expect(res.body.kitchen.slug).toBe('spice-route-kitchen');
      expect(res.body.dishes).toHaveLength(6);
      expect(res.body.dishes.every((d: { available: boolean }) => d.available)).toBe(true);

      const paneer = res.body.dishes.find((d: { id: string }) => d.id === 'seed_dish_spice_paneer');
      expect(paneer).toMatchObject({
        name: 'Paneer Butter Masala',
        category: 'Main Course',
        priceCents: 18900,
        prepTimeMin: 25,
        isVeg: true,
      });
    });

    it('answers an unknown kitchen slug with 404', async () => {
      await request(app.getHttpServer()).get('/api/v1/kitchens/no-such-kitchen').expect(404);
    });
  });

  describe('owner kitchens', () => {
    it('requires authentication for /kitchens/mine', async () => {
      await request(app.getHttpServer()).get('/api/v1/kitchens/mine').expect(401);
    });

    it('returns the owner kitchens with the full menu', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/kitchens/mine')
        .set(as(ownerToken))
        .expect(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0]).toMatchObject({ slug: 'spice-route-kitchen', owner: { username: 'demo_chef' } });
      expect(res.body[0].dishes).toHaveLength(6);
    });

    it('returns an empty list for a user who owns no kitchen', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/kitchens/mine')
        .set(as(custToken))
        .expect(200);
      expect(res.body).toEqual([]);
    });
  });

  describe('self-service kitchen onboarding', () => {
    it('requires authentication and validates the kitchen payload', async () => {
      const server = app.getHttpServer();
      await request(server)
        .post('/api/v1/kitchens')
        .send({ name: 'Some Kitchen', area: 'Indiranagar' })
        .expect(401);
      await request(server)
        .post('/api/v1/kitchens')
        .set(as(custToken))
        .send({ name: 'A', area: 'Indiranagar' })
        .expect(422);
      await request(server)
        .post('/api/v1/kitchens')
        .set(as(custToken))
        .send({ name: 'Some Kitchen', area: 'Indiranagar', isOpen: true })
        .expect(422);
      await request(server)
        .post('/api/v1/kitchens')
        .set(as(custToken))
        .send({ name: 'Some Kitchen', area: 'Indiranagar', imageUrl: 'javascript:alert(1)' })
        .expect(400);
    });

    it('creates a pending kitchen, guards it until approved, and supports reject + resubmit', async () => {
      const server = app.getHttpServer();
      const name = `E2E Cloud Kitchen ${stamp}`;
      const payload = { name, area: 'Indiranagar', tagline: 'Home-style meals, cooked to order.' };

      const created = await request(server)
        .post('/api/v1/kitchens')
        .set(as(custToken))
        .send(payload)
        .expect(201);
      expect(created.body).toMatchObject({
        name,
        slug: `e2e-cloud-kitchen-${stamp}`,
        area: 'Indiranagar',
        tagline: payload.tagline,
        imageUrl: null,
        isOpen: false,
        status: 'PENDING',
        reviewNote: null,
        owner: { username: customers.cust.username },
        dishes: [],
      });
      const kitchenId = created.body.id as string;

      const mine = await request(server)
        .get('/api/v1/kitchens/mine')
        .set(as(custToken))
        .expect(200);
      expect(mine.body.some((k: { id: string }) => k.id === kitchenId)).toBe(true);

      const duplicate = await request(server)
        .post('/api/v1/kitchens')
        .set(as(custToken))
        .send(payload)
        .expect(201);
      expect(duplicate.body.slug).toBe(`e2e-cloud-kitchen-${stamp}-2`);
      expect(duplicate.body.status).toBe('PENDING');

      // Pending kitchens stay off the public marketplace and appear in the admin queue.
      const hiddenList = await request(server).get('/api/v1/kitchens').expect(200);
      expect(hiddenList.body.some((k: { id: string }) => k.id === kitchenId)).toBe(false);
      await request(server)
        .get(`/api/v1/kitchens/${created.body.slug}`)
        .expect(404);

      const adminList = await request(server)
        .get('/api/v1/admin/kitchens')
        .set(as(adminToken))
        .expect(200);
      expect(adminList.body.find((k: { id: string }) => k.id === kitchenId)).toMatchObject({
        status: 'PENDING',
        reviewNote: null,
      });

      // Nobody else can manage it, and the owner cannot open it before approval.
      await request(server)
        .patch(`/api/v1/kitchens/${kitchenId}`)
        .set(as(otherToken))
        .send({ isOpen: true })
        .expect(403);
      await request(server)
        .patch(`/api/v1/kitchens/${kitchenId}`)
        .set(as(custToken))
        .send({ isOpen: true })
        .expect(400);

      await request(server)
        .patch(`/api/v1/admin/kitchens/${kitchenId}/review`)
        .set(as(ownerToken))
        .send({ status: 'APPROVED' })
        .expect(403);
      await request(server)
        .patch(`/api/v1/admin/kitchens/${kitchenId}/review`)
        .set(as(adminToken))
        .send({ status: 'MAYBE' })
        .expect(422);

      const rejected = await request(server)
        .patch(`/api/v1/admin/kitchens/${kitchenId}/review`)
        .set(as(adminToken))
        .send({ status: 'REJECTED', note: 'Please add a cover photo' })
        .expect(200);
      expect(rejected.body).toMatchObject({
        status: 'REJECTED',
        reviewNote: 'Please add a cover photo',
        isOpen: false,
      });
      expect(rejected.body.reviewedAt).toEqual(expect.any(String));

      const mineRejected = await request(server)
        .get('/api/v1/kitchens/mine')
        .set(as(custToken))
        .expect(200);
      expect(mineRejected.body.find((k: { id: string }) => k.id === kitchenId)).toMatchObject({
        status: 'REJECTED',
        reviewNote: 'Please add a cover photo',
      });

      const resubmitted = await request(server)
        .patch(`/api/v1/kitchens/${kitchenId}`)
        .set(as(custToken))
        .send({ tagline: 'Now with a cover photo coming soon.' })
        .expect(200);
      expect(resubmitted.body).toMatchObject({
        status: 'PENDING',
        reviewNote: null,
        reviewedAt: null,
        isOpen: false,
      });

      const approved = await request(server)
        .patch(`/api/v1/admin/kitchens/${kitchenId}/review`)
        .set(as(adminToken))
        .send({ status: 'APPROVED' })
        .expect(200);
      expect(approved.body.status).toBe('APPROVED');

      const publicList = await request(server).get('/api/v1/kitchens').expect(200);
      expect(
        publicList.body.find((k: { id: string }) => k.id === kitchenId),
      ).toMatchObject({ dishCount: 0, minPriceCents: null, isOpen: false });

      const opened = await request(server)
        .patch(`/api/v1/kitchens/${kitchenId}`)
        .set(as(custToken))
        .send({ isOpen: true })
        .expect(200);
      expect(opened.body.isOpen).toBe(true);
    });

    it('lets a signed-in user upload a kitchen cover', async () => {
      const server = app.getHttpServer();
      const imageUrl = '/api/v1/kitchens/image';
      const fakePng = Buffer.from('fake-kitchen-png');

      await request(server)
        .post(imageUrl)
        .attach('file', fakePng, { filename: 'cover.png', contentType: 'image/png' })
        .expect(401);
      await request(server)
        .post(imageUrl)
        .set(as(custToken))
        .attach('file', fakePng, { filename: 'cover.txt', contentType: 'text/plain' })
        .expect(400);

      const uploaded = await request(server)
        .post(imageUrl)
        .set(as(custToken))
        .attach('file', fakePng, { filename: 'cover.png', contentType: 'image/png' })
        .expect(201);
      expect(uploaded.body.imageUrl).toMatch(/^\/uploads\/kitchens\/kitchen-.*\.png$/);
      const uploadedPath = join(process.cwd(), uploaded.body.imageUrl as string);
      expect(existsSync(uploadedPath)).toBe(true);
      unlinkSync(uploadedPath);
    });
  });

  describe('placing orders (COD)', () => {
    it('requires authentication', async () => {
      await request(app.getHttpServer()).post('/api/v1/orders').send(orderBody()).expect(401);
    });

    it('places an order with server-side prices and flat delivery', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/orders')
        .set(as(custToken))
        .send(orderBody())
        .expect(201);

      expect(res.body).toMatchObject({
        status: 'PLACED',
        paymentMethod: 'COD',
        paymentStatus: 'PENDING',
        paidAt: null,
        subtotalCents: 34700, // 189 + 79 × 2
        deliveryFeeCents: 2500,
        totalCents: 37200,
        address: ADDRESS_TEXT,
        deliveryAddress: { ...ADDRESS },
        note: 'Extra chutney',
        nextStatuses: ['CANCELLED'],
      });
      expect(res.body.history).toHaveLength(1);
      expect(res.body.history[0].status).toBe('PLACED');
      expect(res.body.kitchen).toMatchObject({
        id: SPICE_KITCHEN_ID,
        slug: 'spice-route-kitchen',
        ownerUsername: 'demo_chef',
      });
      expect(res.body.customer).toMatchObject({ username: customers.cust.username });
      expect(res.body.items).toHaveLength(2);
      const paratha = res.body.items.find(
        (i: { dishId: string }) => i.dishId === 'seed_dish_spice_paratha',
      );
      expect(paratha).toMatchObject({ name: 'Aloo Paratha', priceCents: 7900, quantity: 2 });
    });

    it('merges duplicate dish lines and rejects over-limit quantities', async () => {
      const merged = await request(app.getHttpServer())
        .post('/api/v1/orders')
        .set(as(custToken))
        .send(
          orderBody({
            items: [
              { dishId: 'seed_dish_spice_omelette', quantity: 1 },
              { dishId: 'seed_dish_spice_omelette', quantity: 1 },
            ],
          }),
        )
        .expect(201);
      expect(merged.body.items).toHaveLength(1);
      expect(merged.body.items[0]).toMatchObject({ name: 'Masala Omelette', quantity: 2 });
      expect(merged.body.subtotalCents).toBe(19800);

      await request(app.getHttpServer())
        .post('/api/v1/orders')
        .set(as(custToken))
        .send(
          orderBody({
            items: [
              { dishId: 'seed_dish_spice_omelette', quantity: 15 },
              { dishId: 'seed_dish_spice_omelette', quantity: 10 },
            ],
          }),
        )
        .expect(400);
    });

    it('rejects an unknown kitchen with 404', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/orders')
        .set(as(custToken))
        .send(orderBody({ kitchenId: 'no-such-kitchen' }))
        .expect(404);
    });

    it('rejects a dish that belongs to another kitchen with 400', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/orders')
        .set(as(custToken))
        .send(
          orderBody({
            items: [{ dishId: 'seed_dish_bake_pizza', quantity: 1 }],
          }),
        )
        .expect(400);
    });

    it('rejects invalid payloads and delivery address fields with 422', async () => {
      const server = app.getHttpServer();
      await request(server).post('/api/v1/orders').set(as(custToken)).send(orderBody({ items: [] })).expect(422);
      await request(server).post('/api/v1/orders').set(as(custToken)).send(orderBody({ colour: 'red' })).expect(422);
      await request(server)
        .post('/api/v1/orders')
        .set(as(custToken))
        .send(orderBody({ pincode: '12345' }))
        .expect(422);
      await request(server)
        .post('/api/v1/orders')
        .set(as(custToken))
        .send(orderBody({ pincode: '012345' }))
        .expect(422);
      await request(server)
        .post('/api/v1/orders')
        .set(as(custToken))
        .send(orderBody({ phone: '12345' }))
        .expect(422);
      await request(server)
        .post('/api/v1/orders')
        .set(as(custToken))
        .send(orderBody({ phone: '5876543210' }))
        .expect(422);
      await request(server)
        .post('/api/v1/orders')
        .set(as(custToken))
        .send(orderBody({ fullName: 'A' }))
        .expect(422);
      await request(server)
        .post('/api/v1/orders')
        .set(as(custToken))
        .send(orderBody({ line1: '  ' }))
        .expect(422);
      const { pincode: _omitted, ...missingPincode } = orderBody();
      await request(server)
        .post('/api/v1/orders')
        .set(as(custToken))
        .send(missingPincode)
        .expect(422);
      await request(server)
        .post('/api/v1/orders')
        .set(as(custToken))
        .send(orderBody({ items: [{ dishId: 'seed_dish_spice_paneer', quantity: 0 }] }))
        .expect(422);
      await request(server)
        .post('/api/v1/orders')
        .set(as(custToken))
        .send(orderBody({ paymentMethod: 'CARD' }))
        .expect(422);
    });

    it('publishes the payment provider config', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/payments/config').expect(200);
      expect(res.body).toEqual(
        expect.objectContaining({
          enabled: expect.any(Boolean),
          provider: expect.stringMatching(/^(razorpay|none)$/),
        }),
      );
    });

    it('can save the delivery address to the address book while ordering', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/orders')
        .set(as(otherToken))
        .send(orderBody({ saveAddress: true }))
        .expect(201);
      expect(res.body.deliveryAddress).toEqual(ADDRESS);

      const saved = await request(app.getHttpServer())
        .get('/api/v1/addresses')
        .set(as(otherToken))
        .expect(200);
      expect(
        saved.body.some(
          (a: { line1: string; pincode: string; isDefault: boolean }) =>
            a.line1 === ADDRESS.line1 && a.pincode === '560034' && a.isDefault === true,
        ),
      ).toBe(true);
    });
  });

  describe('saved addresses', () => {
    it('requires authentication', async () => {
      await request(app.getHttpServer()).get('/api/v1/addresses').expect(401);
      await request(app.getHttpServer()).post('/api/v1/addresses').send(ADDRESS).expect(401);
    });

    it('validates address fields', async () => {
      const server = app.getHttpServer();
      await request(server)
        .post('/api/v1/addresses')
        .set(as(custToken))
        .send({ ...ADDRESS, pincode: '999' })
        .expect(422);
      await request(server)
        .post('/api/v1/addresses')
        .set(as(custToken))
        .send({ ...ADDRESS, phone: '1234567890' })
        .expect(422);
      await request(server)
        .post('/api/v1/addresses')
        .set(as(custToken))
        .send({ fullName: 'Only Name' })
        .expect(422);
    });

    it('creates, edits, defaults, isolates and deletes addresses', async () => {
      const server = app.getHttpServer();
      const first = await request(server)
        .post('/api/v1/addresses')
        .set(as(custToken))
        .send({ ...ADDRESS, label: 'Home' })
        .expect(201);
      expect(first.body).toMatchObject({
        ...ADDRESS,
        label: 'Home',
        isDefault: true,
      });
      const firstId = first.body.id as string;

      const second = await request(server)
        .post('/api/v1/addresses')
        .set(as(custToken))
        .send({
          ...ADDRESS,
          fullName: 'Office Receiver',
          label: 'Work',
          line1: '3rd Floor, Tech Park',
          line2: 'Outer Ring Road',
          landmark: '',
          isDefault: true,
        })
        .expect(201);
      expect(second.body.isDefault).toBe(true);
      expect(second.body.landmark).toBeNull();
      const secondId = second.body.id as string;

      const afterSecond = await request(server)
        .get('/api/v1/addresses')
        .set(as(custToken))
        .expect(200);
      const refreshedFirst = afterSecond.body.find((a: { id: string }) => a.id === firstId);
      expect(refreshedFirst.isDefault).toBe(false);

      // another user can neither see nor mutate these addresses
      await request(server)
        .patch(`/api/v1/addresses/${firstId}`)
        .set(as(otherToken))
        .send({ label: 'Hijacked' })
        .expect(404);
      await request(server)
        .delete(`/api/v1/addresses/${firstId}`)
        .set(as(otherToken))
        .expect(404);

      const edited = await request(server)
        .patch(`/api/v1/addresses/${firstId}`)
        .set(as(custToken))
        .send({ label: 'Parents', pincode: '560001', isDefault: true })
        .expect(200);
      expect(edited.body).toMatchObject({ label: 'Parents', pincode: '560001', isDefault: true });

      await request(server)
        .patch(`/api/v1/addresses/${secondId}`)
        .set(as(custToken))
        .send({ phone: '123' })
        .expect(422);

      await request(server)
        .delete(`/api/v1/addresses/${secondId}`)
        .set(as(custToken))
        .expect(204);
      const remaining = await request(server)
        .get('/api/v1/addresses')
        .set(as(custToken))
        .expect(200);
      expect(remaining.body.some((a: { id: string }) => a.id === secondId)).toBe(false);
    });
  });

  describe('tracking, ownership and the status machine', () => {
    let orderId = '';

    beforeAll(async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/orders')
        .set(as(custToken))
        .send(orderBody())
        .expect(201);
      orderId = res.body.id;
    });

    it('lists my orders but never another user’s', async () => {
      const mine = await request(app.getHttpServer())
        .get('/api/v1/orders')
        .set(as(custToken))
        .expect(200);
      expect(mine.body.some((o: { id: string }) => o.id === orderId)).toBe(true);

      const other = await request(app.getHttpServer())
        .get('/api/v1/orders')
        .set(as(otherToken))
        .expect(200);
      expect(other.body.some((o: { id: string }) => o.id === orderId)).toBe(false);
    });

    it('hides the order from unrelated users', async () => {
      await request(app.getHttpServer()).get(`/api/v1/orders/${orderId}`).set(as(otherToken)).expect(403);
      await request(app.getHttpServer())
        .patch(`/api/v1/orders/${orderId}/status`)
        .set(as(otherToken))
        .send({ status: 'ACCEPTED' })
        .expect(403);
    });

    it('shows the order to its customer and the owning kitchen', async () => {
      const cust = await request(app.getHttpServer())
        .get(`/api/v1/orders/${orderId}`)
        .set(as(custToken))
        .expect(200);
      expect(cust.body.nextStatuses).toEqual(['CANCELLED']);

      const ownerList = await request(app.getHttpServer())
        .get('/api/v1/kitchen/orders')
        .set(as(ownerToken))
        .expect(200);
      expect(ownerList.body.some((o: { id: string }) => o.id === orderId)).toBe(true);

      const ownerDetail = await request(app.getHttpServer())
        .get(`/api/v1/orders/${orderId}`)
        .set(as(ownerToken))
        .expect(200);
      expect(ownerDetail.body.nextStatuses).toEqual(['ACCEPTED', 'CANCELLED']);
    });

    it('returns no owner orders to a user without kitchens', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/kitchen/orders')
        .set(as(custToken))
        .expect(200);
      expect(res.body).toEqual([]);
    });

    it('lets only the kitchen advance the order', async () => {
      const server = app.getHttpServer();

      // customer may not accept on the kitchen's behalf
      await request(server)
        .patch(`/api/v1/orders/${orderId}/status`)
        .set(as(custToken))
        .send({ status: 'ACCEPTED' })
        .expect(403);

      const steps: Array<[string, string[]]> = [
        ['ACCEPTED', ['PREPARING', 'CANCELLED']],
        ['PREPARING', ['READY']],
        ['READY', ['OUT_FOR_DELIVERY']],
        ['OUT_FOR_DELIVERY', ['DELIVERED']],
        ['DELIVERED', []],
      ];
      let expectedHistoryLength = 1;
      for (const [status, next] of steps) {
        const res = await request(server)
          .patch(`/api/v1/orders/${orderId}/status`)
          .set(as(ownerToken))
          .send({ status })
          .expect(200);
        expect(res.body.status).toBe(status);
        expect(res.body.nextStatuses).toEqual(next);
        expectedHistoryLength += 1;
        expect(res.body.history).toHaveLength(expectedHistoryLength);
        expect(res.body.history.at(-1).status).toBe(status);
      }

      // delivered is terminal
      await request(server)
        .patch(`/api/v1/orders/${orderId}/status`)
        .set(as(ownerToken))
        .send({ status: 'CANCELLED' })
        .expect(400);
    });

    it('surfaces order status and new-order activity in notifications', async () => {
      const waitFor = async (
        token: string,
        predicate: (n: { type: string; order?: { id: string; status: string } }) => boolean,
      ) => {
        for (let attempt = 0; attempt < 30; attempt += 1) {
          const res = await request(app.getHttpServer())
            .get('/api/v1/notifications')
            .set(as(token))
            .expect(200);
          if (res.body.items.some(predicate)) return res.body.items;
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
        return [];
      };

      const customerItems = await waitFor(
        custToken,
        (n) => n.type === 'ORDER_STATUS' && n.order?.id === orderId && n.order.status === 'DELIVERED',
      );
      expect(customerItems).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: 'ORDER_STATUS',
            order: { id: orderId, kitchenName: 'Spice Route Kitchen', status: 'DELIVERED' },
          }),
        ]),
      );
      expect(
        customerItems.some(
          (n: { type: string; order?: { id: string; status: string } }) =>
            n.order?.id === orderId && n.order.status === 'PLACED',
        ),
      ).toBe(false);

      const ownerItems = await waitFor(
        ownerToken,
        (n) => n.type === 'NEW_ORDER' && n.order?.id === orderId,
      );
      expect(ownerItems).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: 'NEW_ORDER',
            order: { id: orderId, kitchenName: 'Spice Route Kitchen', status: 'PLACED' },
          }),
        ]),
      );
    });

    it('lets the customer cancel while PLACED but not after acceptance', async () => {
      const server = app.getHttpServer();
      const place = await request(server).post('/api/v1/orders').set(as(custToken)).send(orderBody()).expect(201);
      const id = place.body.id;

      const cancelled = await request(server)
        .patch(`/api/v1/orders/${id}/status`)
        .set(as(custToken))
        .send({ status: 'CANCELLED' })
        .expect(200);
      expect(cancelled.body.status).toBe('CANCELLED');
      expect(cancelled.body.nextStatuses).toEqual([]);

      // cancelled is terminal — the kitchen cannot revive it
      await request(server)
        .patch(`/api/v1/orders/${id}/status`)
        .set(as(ownerToken))
        .send({ status: 'ACCEPTED' })
        .expect(400);

      const second = await request(server).post('/api/v1/orders').set(as(custToken)).send(orderBody()).expect(201);
      await request(server)
        .patch(`/api/v1/orders/${second.body.id}/status`)
        .set(as(ownerToken))
        .send({ status: 'ACCEPTED' })
        .expect(200);
      await request(server)
        .patch(`/api/v1/orders/${second.body.id}/status`)
        .set(as(custToken))
        .send({ status: 'CANCELLED' })
        .expect(403);
    });

    it('lets the kitchen reject an accepted order and rejects invalid status values', async () => {
      const server = app.getHttpServer();
      const place = await request(server).post('/api/v1/orders').set(as(custToken)).send(orderBody()).expect(201);
      const id = place.body.id;
      await request(server)
        .patch(`/api/v1/orders/${id}/status`)
        .set(as(ownerToken))
        .send({ status: 'ACCEPTED' })
        .expect(200);
      const rejected = await request(server)
        .patch(`/api/v1/orders/${id}/status`)
        .set(as(ownerToken))
        .send({ status: 'CANCELLED' })
        .expect(200);
      expect(rejected.body.status).toBe('CANCELLED');

      await request(server)
        .patch(`/api/v1/orders/${id}/status`)
        .set(as(ownerToken))
        .send({ status: 'FLYING' })
        .expect(422);
    });
  });

  describe('owner menu management', () => {
    it('lets an owner edit and open/close their kitchen, but not someone else kitchen', async () => {
      const server = app.getHttpServer();
      const url = `/api/v1/kitchens/${SPICE_KITCHEN_ID}`;

      await request(server).patch(url).send({ isOpen: false }).expect(401);
      await request(server).patch(url).set(as(custToken)).send({ isOpen: false }).expect(403);
      await request(server).patch(url).set(as(bakerToken)).send({ isOpen: false }).expect(403);

      try {
        const closed = await request(server)
          .patch(url)
          .set(as(ownerToken))
          .send({ isOpen: false })
          .expect(200);
        expect(closed.body.isOpen).toBe(false);

        await request(server)
          .post('/api/v1/orders')
          .set(as(custToken))
          .send(orderBody())
          .expect(400);

        const opened = await request(server)
          .patch(url)
          .set(as(ownerToken))
          .send({ isOpen: true, tagline: 'Fresh from the spice route' })
          .expect(200);
        expect(opened.body).toMatchObject({ isOpen: true, tagline: 'Fresh from the spice route' });

        const publicDetail = await request(server)
          .get('/api/v1/kitchens/spice-route-kitchen')
          .expect(200);
        expect(publicDetail.body.kitchen.tagline).toBe('Fresh from the spice route');
      } finally {
        await request(server)
          .patch(url)
          .set(as(ownerToken))
          .send({ isOpen: true, tagline: 'North Indian comfort food, packed hot and fresh.' });
      }
    });

    it('lets an owner and admin create, edit, hide and delete dishes with validation', async () => {
      const server = app.getHttpServer();
      const dishesUrl = `/api/v1/kitchens/${SPICE_KITCHEN_ID}/dishes`;
      const payload = {
        name: `E2E Paneer Wrap ${stamp}`,
        description: 'Whole-wheat wrap with paneer tikka.',
        category: 'Wraps',
        priceCents: 15900,
        prepTimeMin: 15,
        isVeg: true,
        imageUrl: 'https://example.com/wrap.jpg',
      };

      await request(server).post(dishesUrl).send(payload).expect(401);
      await request(server).post(dishesUrl).set(as(custToken)).send(payload).expect(403);
      await request(server).post(dishesUrl).set(as(bakerToken)).send(payload).expect(403);

      await request(server)
        .post(dishesUrl)
        .set(as(ownerToken))
        .send({ ...payload, priceCents: 0 })
        .expect(422);
      await request(server)
        .post(dishesUrl)
        .set(as(ownerToken))
        .send({ ...payload, prepTimeMin: 0 })
        .expect(422);
      await request(server)
        .post(dishesUrl)
        .set(as(ownerToken))
        .send({ ...payload, category: '' })
        .expect(422);
      await request(server)
        .post(dishesUrl)
        .set(as(ownerToken))
        .send({ ...payload, imageUrl: 'javascript:alert(1)' })
        .expect(400);

      const created = await request(server)
        .post(dishesUrl)
        .set(as(ownerToken))
        .send(payload)
        .expect(201);
      expect(created.body).toMatchObject({
        name: payload.name,
        category: 'Wraps',
        priceCents: 15900,
        prepTimeMin: 15,
        isVeg: true,
        available: true,
        imageUrl: payload.imageUrl,
      });
      const dishId = created.body.id as string;
      createdDishIds.push(dishId);

      const publicCreated = await request(server)
        .get('/api/v1/kitchens/spice-route-kitchen')
        .expect(200);
      expect(publicCreated.body.dishes.some((d: { id: string }) => d.id === dishId)).toBe(true);

      await request(server)
        .patch(`${dishesUrl}/${dishId}`)
        .set(as(bakerToken))
        .send({ priceCents: 18900 })
        .expect(403);

      const editedByAdmin = await request(server)
        .patch(`${dishesUrl}/${dishId}`)
        .set(as(adminToken))
        .send({ priceCents: 16900, available: false, category: 'Wraps & Rolls' })
        .expect(200);
      expect(editedByAdmin.body).toMatchObject({
        priceCents: 16900,
        available: false,
        category: 'Wraps & Rolls',
      });

      const hiddenPublic = await request(server)
        .get('/api/v1/kitchens/spice-route-kitchen')
        .expect(200);
      expect(hiddenPublic.body.dishes.some((d: { id: string }) => d.id === dishId)).toBe(false);

      const editedByOwner = await request(server)
        .patch(`${dishesUrl}/${dishId}`)
        .set(as(ownerToken))
        .send({ available: true, description: '' })
        .expect(200);
      expect(editedByOwner.body).toMatchObject({ available: true, description: null });

      await request(server)
        .patch(`${dishesUrl}/${dishId}`)
        .set(as(ownerToken))
        .send({})
        .expect(400);

      await request(server).delete(`${dishesUrl}/${dishId}`).set(as(bakerToken)).expect(403);
      await request(server).delete(`${dishesUrl}/${dishId}`).set(as(ownerToken)).expect(204);
      const afterDelete = await request(server)
        .get('/api/v1/kitchens/spice-route-kitchen')
        .expect(200);
      expect(afterDelete.body.dishes.some((d: { id: string }) => d.id === dishId)).toBe(false);
    });

    it('uploads dish images for owners only and cleans up on delete', async () => {
      const server = app.getHttpServer();
      const imageUrl = `/api/v1/kitchens/${SPICE_KITCHEN_ID}/dishes/image`;
      const fakePng = Buffer.from('fake-png-bytes');

      await request(server)
        .post(imageUrl)
        .attach('file', fakePng, { filename: 'dish.png', contentType: 'image/png' })
        .expect(401);
      await request(server)
        .post(imageUrl)
        .set(as(custToken))
        .attach('file', fakePng, { filename: 'dish.png', contentType: 'image/png' })
        .expect(403);
      await request(server)
        .post(imageUrl)
        .set(as(ownerToken))
        .attach('file', fakePng, { filename: 'dish.txt', contentType: 'text/plain' })
        .expect(400);

      const uploaded = await request(server)
        .post(imageUrl)
        .set(as(ownerToken))
        .attach('file', fakePng, { filename: 'dish.png', contentType: 'image/png' })
        .expect(201);
      expect(uploaded.body.imageUrl).toMatch(/^\/uploads\/dishes\/dish-.*\.png$/);
      const uploadedUrl = uploaded.body.imageUrl as string;
      expect(existsSync(join(process.cwd(), uploadedUrl))).toBe(true);

      const created = await request(server)
        .post(`/api/v1/kitchens/${SPICE_KITCHEN_ID}/dishes`)
        .set(as(ownerToken))
        .send({
          name: `E2E Uploaded Dish ${stamp}`,
          category: 'Specials',
          priceCents: 9900,
          prepTimeMin: 10,
          isVeg: true,
          imageUrl: uploadedUrl,
        })
        .expect(201);
      const dishId = created.body.id as string;
      createdDishIds.push(dishId);

      await request(server)
        .delete(`/api/v1/kitchens/${SPICE_KITCHEN_ID}/dishes/${dishId}`)
        .set(as(ownerToken))
        .expect(204);
      expect(existsSync(join(process.cwd(), uploadedUrl))).toBe(false);
    });
  });

  describe('admin panel', () => {
    it('requires the ADMIN role for admin lists', async () => {
      const server = app.getHttpServer();
      await request(server).get('/api/v1/admin/kitchens').expect(401);
      await request(server).get('/api/v1/admin/kitchens').set(as(custToken)).expect(403);
      await request(server).get('/api/v1/admin/kitchens').set(as(ownerToken)).expect(403);
      await request(server).get('/api/v1/admin/orders').set(as(custToken)).expect(403);
      await request(server).get('/api/v1/admin/orders').set(as(ownerToken)).expect(403);

      const kitchens = await request(server)
        .get('/api/v1/admin/kitchens')
        .set(as(adminToken))
        .expect(200);
      expect(Array.isArray(kitchens.body)).toBe(true);
      const spice = kitchens.body.find((k: { id: string }) => k.id === SPICE_KITCHEN_ID);
      expect(spice).toBeDefined();
      expect(spice.owner.username).toBe('demo_chef');
      expect(spice.dishes.length).toBeGreaterThanOrEqual(6);
      expect(
        spice.dishes.every((d: { category?: string }) => typeof d.category === 'string' && d.category.length > 0),
      ).toBe(true);

      const orders = await request(server)
        .get('/api/v1/admin/orders')
        .set(as(adminToken))
        .expect(200);
      expect(Array.isArray(orders.body)).toBe(true);
      expect(orders.body.some((o: { id: string }) => o.id === 'seed_order_1')).toBe(true);
    });

    it('lets admin view stats, manage roles and ban/unban users with guardrails', async () => {
      const server = app.getHttpServer();
      await request(server).get('/api/v1/admin/stats').set(as(custToken)).expect(403);
      await request(server).get('/api/v1/admin/users').set(as(custToken)).expect(403);

      const stats = await request(server)
        .get('/api/v1/admin/stats')
        .set(as(adminToken))
        .expect(200);
      expect(stats.body).toEqual({
        users: expect.any(Number),
        bannedUsers: expect.any(Number),
        kitchens: expect.any(Number),
        pendingKitchens: expect.any(Number),
        openKitchens: expect.any(Number),
        dishes: expect.any(Number),
        orders: expect.any(Number),
        activeOrders: expect.any(Number),
        deliveredRevenueCents: expect.any(Number),
      });
      expect(stats.body.users).toBeGreaterThanOrEqual(4);
      expect(stats.body.kitchens).toBeGreaterThanOrEqual(2);
      expect(stats.body.dishes).toBeGreaterThanOrEqual(11);
      expect(stats.body.orders).toBeGreaterThanOrEqual(1);

      const users = await request(server)
        .get('/api/v1/admin/users')
        .set(as(adminToken))
        .expect(200);
      const adminRow = users.body.find((u: { username: string }) => u.username === 'demo_admin');
      const otherRow = users.body.find(
        (u: { username: string }) => u.username === customers.other.username,
      );
      expect(otherRow).toMatchObject({
        role: 'USER',
        isBanned: false,
        recipesCount: 0,
        kitchensCount: 0,
        ordersCount: expect.any(Number),
      });
      expect(adminRow).toBeDefined();

      await request(server)
        .patch(`/api/v1/admin/users/${adminRow.id}/role`)
        .set(as(adminToken))
        .send({ role: 'USER' })
        .expect(400);
      await request(server)
        .patch(`/api/v1/admin/users/${adminRow.id}/ban`)
        .set(as(adminToken))
        .send({ banned: true })
        .expect(400);
      await request(server)
        .patch(`/api/v1/admin/users/${otherRow.id}/role`)
        .set(as(custToken))
        .send({ role: 'ADMIN' })
        .expect(403);

      // Capture a live refresh token before banning so we can prove it is revoked.
      const otherLogin = await request(server)
        .post('/api/v1/auth/login')
        .send({ emailOrUsername: customers.other.username, password: customers.other.password })
        .expect(200);
      const otherCookie = (
        otherLogin.headers['set-cookie'] as unknown as string[]
      )
        .find((c) => c.startsWith('recipehub_refresh='))!
        .split(';')[0];

      try {
        const promoted = await request(server)
          .patch(`/api/v1/admin/users/${otherRow.id}/role`)
          .set(as(adminToken))
          .send({ role: 'ADMIN' })
          .expect(200);
        expect(promoted.body.role).toBe('ADMIN');
        await request(server).get('/api/v1/admin/stats').set(as(otherToken)).expect(200);

        const demoted = await request(server)
          .patch(`/api/v1/admin/users/${otherRow.id}/role`)
          .set(as(adminToken))
          .send({ role: 'USER' })
          .expect(200);
        expect(demoted.body.role).toBe('USER');
        await request(server).get('/api/v1/admin/stats').set(as(otherToken)).expect(403);

        const banned = await request(server)
          .patch(`/api/v1/admin/users/${otherRow.id}/ban`)
          .set(as(adminToken))
          .send({ banned: true, reason: 'Spam orders' })
          .expect(200);
        expect(banned.body).toMatchObject({
          isBanned: true,
          banReason: 'Spam orders',
        });
        expect(banned.body.bannedAt).toEqual(expect.any(String));

        await request(server).get('/api/v1/users/me').set(as(otherToken)).expect(401);
        await request(server)
          .post('/api/v1/auth/login')
          .send({ emailOrUsername: customers.other.username, password: customers.other.password })
          .expect(401);
        await request(server)
          .post('/api/v1/auth/refresh')
          .set('Cookie', otherCookie)
          .expect(401);

        const unbanned = await request(server)
          .patch(`/api/v1/admin/users/${otherRow.id}/ban`)
          .set(as(adminToken))
          .send({ banned: false })
          .expect(200);
        expect(unbanned.body).toMatchObject({
          isBanned: false,
          banReason: null,
          bannedAt: null,
        });
        await request(server)
          .post('/api/v1/auth/login')
          .send({ emailOrUsername: customers.other.username, password: customers.other.password })
          .expect(200);
        await request(server)
          .post('/api/v1/auth/refresh')
          .set('Cookie', otherCookie)
          .expect(401);
      } finally {
        await request(server)
          .patch(`/api/v1/admin/users/${otherRow.id}/role`)
          .set(as(adminToken))
          .send({ role: 'USER' });
        await request(server)
          .patch(`/api/v1/admin/users/${otherRow.id}/ban`)
          .set(as(adminToken))
          .send({ banned: false });
      }
    });

    it('lets admin view any order and advance delivery status', async () => {
      const server = app.getHttpServer();
      const placed = await request(server)
        .post('/api/v1/orders')
        .set(as(custToken))
        .send(orderBody())
        .expect(201);
      const id = placed.body.id as string;

      const adminDetail = await request(server)
        .get(`/api/v1/orders/${id}`)
        .set(as(adminToken))
        .expect(200);
      expect(adminDetail.body.nextStatuses).toEqual(['ACCEPTED', 'CANCELLED']);

      const accepted = await request(server)
        .patch(`/api/v1/orders/${id}/status`)
        .set(as(adminToken))
        .send({ status: 'ACCEPTED' })
        .expect(200);
      expect(accepted.body.status).toBe('ACCEPTED');
      expect(accepted.body.nextStatuses).toEqual(['PREPARING', 'CANCELLED']);
      expect(accepted.body.history.map((h: { status: string }) => h.status)).toEqual([
        'PLACED',
        'ACCEPTED',
      ]);

      const list = await request(server)
        .get('/api/v1/admin/orders')
        .set(as(adminToken))
        .expect(200);
      const fromList = list.body.find((o: { id: string }) => o.id === id);
      expect(fromList.status).toBe('ACCEPTED');
      expect(fromList.nextStatuses).toEqual(['PREPARING', 'CANCELLED']);
    });

    it('lets admin manage another kitchen and its dishes', async () => {
      const server = app.getHttpServer();
      const bakeId = 'seed_kitchen_bake';
      const original = await request(server)
        .get('/api/v1/kitchens/miras-bake-house')
        .expect(200);
      const originalTagline = original.body.kitchen.tagline as string | null;

      try {
        const updated = await request(server)
          .patch(`/api/v1/kitchens/${bakeId}`)
          .set(as(adminToken))
          .send({ tagline: 'Admin updated tagline' })
          .expect(200);
        expect(updated.body.tagline).toBe('Admin updated tagline');

        const created = await request(server)
          .post(`/api/v1/kitchens/${bakeId}/dishes`)
          .set(as(adminToken))
          .send({
            name: `Admin Special ${stamp}`,
            category: 'Specials',
            priceCents: 19900,
            prepTimeMin: 20,
            isVeg: false,
            available: false,
          })
          .expect(201);
        createdDishIds.push(created.body.id);
        expect(created.body).toMatchObject({ category: 'Specials', available: false, isVeg: false });

        await request(server)
          .delete(`/api/v1/kitchens/${bakeId}/dishes/${created.body.id}`)
          .set(as(adminToken))
          .expect(204);
      } finally {
        await request(server)
          .patch(`/api/v1/kitchens/${bakeId}`)
          .set(as(adminToken))
          .send({ tagline: originalTagline });
      }
    });
  });

  describe('dish reviews and moderation', () => {
    const PANEER = 'seed_dish_spice_paneer';
    const PARATHA = 'seed_dish_spice_paratha';
    const PULAO = 'seed_dish_spice_pulao';
    let orderId = '';
    let paneerReviewId = '';
    let parathaReviewId = '';
    let lowReviewIds: string[] = [];
    let reportId = '';

    async function deliverOrder(id: string) {
      const server = app.getHttpServer();
      for (const status of ['ACCEPTED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED']) {
        await request(server)
          .patch(`/api/v1/orders/${id}/status`)
          .set(as(ownerToken))
          .send({ status })
          .expect(200);
      }
    }

    beforeAll(async () => {
      const prisma = app.get(PrismaService);
      const stale = await prisma.dishReview.findMany({
        where: { dishId: PANEER },
        select: { id: true },
      });
      if (stale.length > 0) {
        await prisma.report.deleteMany({
          where: { targetType: 'DISH_REVIEW', targetId: { in: stale.map((r) => r.id) } },
        });
        await prisma.dishReview.deleteMany({ where: { id: { in: stale.map((r) => r.id) } } });
      }
      await prisma.dish.update({
        where: { id: PANEER },
        data: { flaggedForReview: false, flagReason: null, flaggedAt: null },
      });

      const placed = await request(app.getHttpServer())
        .post('/api/v1/orders')
        .set(as(custToken))
        .send(orderBody())
        .expect(201);
      orderId = placed.body.id;
    });

    it('gates reviews to the customer delivered order, its dishes and one per dish', async () => {
      const server = app.getHttpServer();
      const url = `/api/v1/orders/${orderId}/reviews`;

      await request(server).post(url).send({ dishId: PANEER, stars: 5 }).expect(401);
      await request(server)
        .post(url)
        .set(as(otherToken))
        .send({ dishId: PANEER, stars: 5 })
        .expect(403);
      await request(server)
        .post(url)
        .set(as(custToken))
        .send({ dishId: PANEER, stars: 5 })
        .expect(400);

      await deliverOrder(orderId);

      await request(server)
        .post(url)
        .set(as(custToken))
        .send({ dishId: PULAO, stars: 5 })
        .expect(400);
      await request(server)
        .post(url)
        .set(as(custToken))
        .send({ dishId: PANEER, stars: 6 })
        .expect(422);
      await request(server)
        .post(url)
        .set(as(custToken))
        .send({ dishId: PANEER, stars: 0 })
        .expect(422);
      await request(server)
        .post(url)
        .set(as(custToken))
        .send({ dishId: PANEER, stars: 4, extra: 'nope' })
        .expect(422);

      const paneer = await request(server)
        .post(url)
        .set(as(custToken))
        .send({ dishId: PANEER, stars: 4, comment: '  Rich and creamy  ' })
        .expect(201);
      paneerReviewId = paneer.body.id;
      expect(paneer.body).toMatchObject({
        dishId: PANEER,
        stars: 4,
        comment: 'Rich and creamy',
        ownerReply: null,
        user: { name: customers.cust.name, username: customers.cust.username },
      });

      await request(server)
        .post(url)
        .set(as(custToken))
        .send({ dishId: PANEER, stars: 5 })
        .expect(409);

      const paratha = await request(server)
        .post(url)
        .set(as(custToken))
        .send({ dishId: PARATHA, stars: 5 })
        .expect(201);
      parathaReviewId = paratha.body.id;

      const detail = await request(server)
        .get(`/api/v1/orders/${orderId}`)
        .set(as(custToken))
        .expect(200);
      expect(detail.body.reviews).toHaveLength(2);
      expect(detail.body.reviews.map((r: { id: string }) => r.id)).toEqual(
        expect.arrayContaining([paneerReviewId, parathaReviewId]),
      );

      const menu = await request(server)
        .get('/api/v1/kitchens/spice-route-kitchen')
        .expect(200);
      const dish = menu.body.dishes.find((d: { id: string }) => d.id === PANEER);
      expect(dish).toMatchObject({ ratingAvg: 4, ratingCount: 1 });
      expect(menu.body.reviews.some((r: { id: string }) => r.id === paneerReviewId)).toBe(true);
      expect(
        menu.body.reviews.find((r: { id: string }) => r.id === paneerReviewId),
      ).toMatchObject({ dishName: 'Paneer Butter Masala', comment: 'Rich and creamy' });
    });

    it('lets only the owning kitchen reply publicly to a visible review', async () => {
      const server = app.getHttpServer();
      const url = `/api/v1/reviews/${paneerReviewId}/reply`;

      await request(server).patch(url).send({ reply: 'Thanks!' }).expect(401);
      await request(server)
        .patch(url)
        .set(as(otherToken))
        .send({ reply: 'Not the owner' })
        .expect(403);
      await request(server)
        .patch(url)
        .set(as(bakerToken))
        .send({ reply: 'Wrong kitchen' })
        .expect(403);
      await request(server)
        .patch(url)
        .set(as(ownerToken))
        .send({ reply: '   ' })
        .expect(422);

      const replied = await request(server)
        .patch(url)
        .set(as(ownerToken))
        .send({ reply: '  Thank you — glad you enjoyed it!  ' })
        .expect(200);
      expect(replied.body).toMatchObject({
        id: paneerReviewId,
        ownerReply: 'Thank you — glad you enjoyed it!',
      });
      expect(replied.body.ownerRepliedAt).toEqual(expect.any(String));

      const menu = await request(server)
        .get('/api/v1/kitchens/spice-route-kitchen')
        .expect(200);
      const review = menu.body.reviews.find((r: { id: string }) => r.id === paneerReviewId);
      expect(review.ownerReply).toBe('Thank you — glad you enjoyed it!');
    });

    it('auto-flags a dish when verified recent reviews are poor', async () => {
      const server = app.getHttpServer();
      for (let i = 0; i < 4; i += 1) {
        const placed = await request(server)
          .post('/api/v1/orders')
          .set(as(custToken))
          .send(orderBody({ items: [{ dishId: PANEER, quantity: 1 }] }))
          .expect(201);
        await deliverOrder(placed.body.id);
        const review = await request(server)
          .post(`/api/v1/orders/${placed.body.id}/reviews`)
          .set(as(custToken))
          .send({ dishId: PANEER, stars: 1, comment: `Cold food ${i}` })
          .expect(201);
        lowReviewIds.push(review.body.id);
      }

      await request(server).get('/api/v1/admin/dish-reviews').set(as(custToken)).expect(403);
      await request(server).get('/api/v1/admin/dish-reviews').set(as(ownerToken)).expect(403);

      const admin = await request(server)
        .get('/api/v1/admin/dish-reviews')
        .set(as(adminToken))
        .expect(200);
      expect(admin.body.flaggedDishes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: PANEER,
            flagReason: expect.stringContaining('Low rating: 1.6★ from 5 verified reviews'),
            ratingAvg: 1.6,
            ratingCount: 5,
          }),
        ]),
      );
      expect(admin.body.reviews.length).toBeGreaterThanOrEqual(6);

      const mine = await request(server)
        .get('/api/v1/kitchens/mine')
        .set(as(ownerToken))
        .expect(200);
      const flaggedDish = mine.body[0].dishes.find((d: { id: string }) => d.id === PANEER);
      expect(flaggedDish).toMatchObject({
        flaggedForReview: true,
        flagReason: expect.stringContaining('Low rating'),
      });
    });

    it('collects dish review reports in the admin queue and supports triage', async () => {
      const server = app.getHttpServer();
      const reportUrl = '/api/v1/reports';
      const body = {
        targetType: 'DISH_REVIEW',
        targetId: lowReviewIds[0],
        reason: 'Abusive language in a review',
      };

      const created = await request(server).post(reportUrl).set(as(otherToken)).send(body).expect(201);
      expect(created.body).toEqual({ reported: true });
      await request(server).post(reportUrl).set(as(otherToken)).send(body).expect(409);
      await request(server)
        .post(reportUrl)
        .set(as(otherToken))
        .send({ targetType: 'DISH_REVIEW', targetId: 'ffffffff-ffff-ffff-ffff-ffffffffffff', reason: 'Ghost' })
        .expect(404);
      await request(server)
        .post(reportUrl)
        .set(as(custToken))
        .send({ targetType: 'COMMENT', targetId: 'ffffffff-ffff-ffff-ffff-ffffffffffff', reason: 'Ghost' })
        .expect(404);

      await request(server).get('/api/v1/admin/reports').set(as(otherToken)).expect(403);
      const queue = await request(server)
        .get('/api/v1/admin/reports')
        .set(as(adminToken))
        .expect(200);
      const row = queue.body.find(
        (r: { targetType: string; targetId: string }) =>
          r.targetType === 'DISH_REVIEW' && r.targetId === lowReviewIds[0],
      );
      expect(row).toMatchObject({
        targetType: 'DISH_REVIEW',
        targetId: lowReviewIds[0],
        reason: body.reason,
        status: 'PENDING',
        targetSummary: expect.stringContaining('Paneer Butter Masala'),
        targetStatus: 'VISIBLE',
        kitchenSlug: 'spice-route-kitchen',
        reporter: { username: customers.other.username },
      });
      reportId = row.id;

      await request(server)
        .patch(`/api/v1/admin/reports/${reportId}`)
        .set(as(otherToken))
        .send({ status: 'REVIEWED' })
        .expect(403);
      await request(server)
        .patch(`/api/v1/admin/reports/${reportId}`)
        .set(as(adminToken))
        .send({ status: 'PENDING' })
        .expect(422);
      const reviewed = await request(server)
        .patch(`/api/v1/admin/reports/${reportId}`)
        .set(as(adminToken))
        .send({ status: 'REVIEWED' })
        .expect(200);
      expect(reviewed.body).toMatchObject({ id: reportId, status: 'REVIEWED' });
      await request(server)
        .patch(`/api/v1/admin/reports/${reportId}`)
        .set(as(adminToken))
        .send({ status: 'REVIEWED' })
        .expect(400);
      const resolved = await request(server)
        .patch(`/api/v1/admin/reports/${reportId}`)
        .set(as(adminToken))
        .send({ status: 'RESOLVED' })
        .expect(200);
      expect(resolved.body.status).toBe('RESOLVED');
    });

    it('lets admins hide and restore reviews, updating ratings, flags and owner replies', async () => {
      const server = app.getHttpServer();
      const url = `/api/v1/admin/dish-reviews/${lowReviewIds[0]}`;

      await request(server).patch(url).send({ hidden: true }).expect(401);
      await request(server).patch(url).set(as(otherToken)).send({ hidden: true }).expect(403);
      await request(server)
        .patch(url)
        .set(as(adminToken))
        .send({ hidden: 'yes' })
        .expect(422);

      const hidden = await request(server)
        .patch(url)
        .set(as(adminToken))
        .send({ hidden: true, note: 'Abusive language' })
        .expect(200);
      expect(hidden.body).toMatchObject({
        status: 'HIDDEN',
        moderationNote: 'Abusive language',
        moderatedById: expect.any(String),
        moderator: { username: 'demo_admin' },
      });
      expect(hidden.body.moderatedAt).toEqual(expect.any(String));
      await request(server)
        .patch(url)
        .set(as(adminToken))
        .send({ hidden: true })
        .expect(400);

      const menuAfterHide = await request(server)
        .get('/api/v1/kitchens/spice-route-kitchen')
        .expect(200);
      expect(menuAfterHide.body.reviews.some((r: { id: string }) => r.id === lowReviewIds[0])).toBe(false);
      const paneerAfterHide = menuAfterHide.body.dishes.find((d: { id: string }) => d.id === PANEER);
      expect(paneerAfterHide).toMatchObject({ ratingAvg: 1.8, ratingCount: 4 });

      const orderDetail = await request(server)
        .get(`/api/v1/orders/${orderId}`)
        .set(as(custToken))
        .expect(200);
      expect(
        orderDetail.body.reviews.find((r: { id: string }) => r.id === paneerReviewId),
      ).toMatchObject({ status: 'VISIBLE' });

      const hiddenOrder = await request(server)
        .get('/api/v1/orders')
        .set(as(custToken))
        .expect(200);
      const reviewOrder = hiddenOrder.body.find((o: { reviews: Array<{ id: string }> }) =>
        o.reviews.some((r) => r.id === lowReviewIds[0]),
      );
      expect(
        reviewOrder.reviews.find((r: { id: string }) => r.id === lowReviewIds[0]).status,
      ).toBe('HIDDEN');

      await request(server)
        .patch(`/api/v1/reviews/${lowReviewIds[0]}/reply`)
        .set(as(ownerToken))
        .send({ reply: 'Sorry about that' })
        .expect(400);

      for (const reviewId of lowReviewIds.slice(1)) {
        await request(server)
          .patch(`/api/v1/admin/dish-reviews/${reviewId}`)
          .set(as(adminToken))
          .send({ hidden: true })
          .expect(200);
      }
      const cleared = await request(server)
        .get('/api/v1/admin/dish-reviews')
        .set(as(adminToken))
        .expect(200);
      expect(cleared.body.flaggedDishes.some((d: { id: string }) => d.id === PANEER)).toBe(false);
      const mineAfterHide = await request(server)
        .get('/api/v1/kitchens/mine')
        .set(as(ownerToken))
        .expect(200);
      expect(
        mineAfterHide.body[0].dishes.find((d: { id: string }) => d.id === PANEER).flaggedForReview,
      ).toBe(false);

      for (const reviewId of lowReviewIds) {
        const restored = await request(server)
          .patch(`/api/v1/admin/dish-reviews/${reviewId}`)
          .set(as(adminToken))
          .send({ hidden: false })
          .expect(200);
        expect(restored.body.status).toBe('VISIBLE');
      }
      const reflagged = await request(server)
        .get('/api/v1/admin/dish-reviews')
        .set(as(adminToken))
        .expect(200);
      expect(reflagged.body.flaggedDishes.some((d: { id: string }) => d.id === PANEER)).toBe(true);
      const menuRestored = await request(server)
        .get('/api/v1/kitchens/spice-route-kitchen')
        .expect(200);
      expect(menuRestored.body.reviews.some((r: { id: string }) => r.id === lowReviewIds[0])).toBe(true);
      expect(
        menuRestored.body.dishes.find((d: { id: string }) => d.id === PANEER),
      ).toMatchObject({ ratingAvg: 1.6, ratingCount: 5 });
    });
  });
});
