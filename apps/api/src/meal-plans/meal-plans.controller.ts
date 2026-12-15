import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import type { User } from '../auth/auth-types.js';
import {
  CompleteEntryDto,
  CreatePlanDto,
  EntryQueryDto,
  UpsertEntryDto,
  WeekQueryDto,
} from './dto/meal-plans.dto.js';
import { MealPlansService } from './meal-plans.service.js';

/** E1–E4 — weekly meal plans (FR-5.1–5.7). Auth required; owner-only mutations. */
@ApiTags('meal-plans')
@ApiBearerAuth()
@Controller('meal-plans')
export class MealPlansController {
  constructor(private readonly plans: MealPlansService) {}

  /** E4 — history: latest 12 weeks. E1 with `?weekStart=`: get-or-create that week. */
  @Get()
  list(@CurrentUser() user: User, @Query() query: WeekQueryDto) {
    if (query.weekStart) return this.plans.getOrCreateWeek(user.id, query.weekStart);
    return this.plans.history(user.id);
  }

  /** E1 — explicit create (same get-or-create semantics as GET with weekStart). */
  @Post()
  create(@CurrentUser() user: User, @Body() body: CreatePlanDto) {
    return this.plans.getOrCreateWeek(user.id, body.weekStart);
  }

  /** E2 — upsert a (date, slot) cell; existing entry is replaced (FR-5.5). */
  @Put(':id/entries')
  upsert(@CurrentUser() user: User, @Param('id') id: string, @Body() body: UpsertEntryDto) {
    return this.plans.upsertEntry(user.id, id, body);
  }

  /** E3 — remove a cell. */
  @Delete(':id/entries')
  @HttpCode(204)
  remove(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Query() query: EntryQueryDto,
  ): Promise<void> {
    return this.plans.deleteEntry(user.id, id, query);
  }

  /** E3 — completed toggle (persists). */
  @Patch(':id/entries/complete')
  complete(@CurrentUser() user: User, @Param('id') id: string, @Body() body: CompleteEntryDto) {
    return this.plans.completeEntry(user.id, id, body);
  }
}
