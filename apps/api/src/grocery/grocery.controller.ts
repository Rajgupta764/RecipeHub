import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import type { User } from '../auth/auth-types.js';
import { AddItemDto, CheckItemDto, FromPlanDto, GroceryWeekQueryDto } from './dto/grocery.dto.js';
import { GroceryService } from './grocery.service.js';

/** F1/F3 — list-level routes: generate from plan, read by week, manual add. */
@ApiTags('grocery-lists')
@ApiBearerAuth()
@Controller('grocery-lists')
export class GroceryListsController {
  constructor(private readonly grocery: GroceryService) {}

  /** F1 — generate/regenerate the list for the plan's week. */
  @Post('from-plan')
  fromPlan(@CurrentUser() user: User, @Body() body: FromPlanDto) {
    return this.grocery.fromPlan(user.id, body.mealPlanId);
  }

  /** F3 — read the week's list (404 when not generated yet). */
  @Get()
  get(@CurrentUser() user: User, @Query() query: GroceryWeekQueryDto) {
    return this.grocery.getForWeek(user.id, query.weekStart);
  }

  /** F3 — add a manual item (survives regeneration). */
  @Post(':id/items')
  addItem(@CurrentUser() user: User, @Param('id') id: string, @Body() body: AddItemDto) {
    return this.grocery.addItem(user.id, id, body);
  }
}

/** F3 — item-level routes: check-off and delete. */
@ApiTags('grocery-items')
@ApiBearerAuth()
@Controller('grocery-items')
export class GroceryItemsController {
  constructor(private readonly grocery: GroceryService) {}

  /** F3 — persisted check/uncheck. */
  @Patch(':id')
  check(@CurrentUser() user: User, @Param('id') id: string, @Body() body: CheckItemDto) {
    return this.grocery.checkItem(user.id, id, body.checked);
  }

  /** F3 — remove an item. */
  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    return this.grocery.removeItem(user.id, id);
  }
}
