import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { App } from 'supertest/types.js';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter.js';

describe('Testimonials (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('GET /api/v1/testimonials is public and returns real 4★+ reviews', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/testimonials').expect(200);

    expect(Array.isArray(res.body)).toBe(true);
    // The suite already requires seed data (search e2e needs veg-pulao);
    // the seed publishes ≥3 substantial 4★+ reviews for the home page.
    expect(res.body.length).toBeGreaterThanOrEqual(3);
    for (const t of res.body) {
      expect(typeof t.quote).toBe('string');
      expect(t.quote.length).toBeGreaterThanOrEqual(20);
      expect(t.stars).toBeGreaterThanOrEqual(4);
      expect(t.stars).toBeLessThanOrEqual(5);
      expect(typeof t.name).toBe('string');
      expect(t.role).toMatch(/^@/);
      expect(typeof t.recipeTitle).toBe('string');
    }
  });
});
