import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { AuthenticationModule, type Duration } from '@nestjs/authentication';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AddressesModule } from './addresses/addresses.module.js';
import { AdminModule } from './admin/admin.module.js';
import { AuthModule } from './auth/auth.module.js';
import { HealthModule } from './health/health.module.js';
import { GroceryModule } from './grocery/grocery.module.js';
import { AiModule } from './ai/ai.module.js';
import { KitchensModule } from './kitchens/kitchens.module.js';
import { MealPlansModule } from './meal-plans/meal-plans.module.js';
import { OrdersModule } from './orders/orders.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { RecipesModule } from './recipes/recipes.module.js';
import { ReviewsModule } from './reviews/reviews.module.js';
import { SearchModule } from './search/search.module.js';
import { SocialModule } from './social/social.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Must come before any module that relies on its global guard.
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        accessToken: {
          key: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
          issuer: 'recipehub-api',
          audience: 'recipehub-web',
          ttl: (config.get<string>('JWT_ACCESS_TTL') ?? '15m') as Duration,
        },
        refreshToken: { ttl: '7d', absoluteTtl: '7d' },
      }),
    }),
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 100 }],
    }),
    PrismaModule,
    UsersModule,
    AuthModule,
    RecipesModule,
    SearchModule,
    SocialModule,
    MealPlansModule,
    GroceryModule,
    AiModule,
    KitchensModule,
    ReviewsModule,
    OrdersModule,
    AddressesModule,
    AdminModule,
    HealthModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
