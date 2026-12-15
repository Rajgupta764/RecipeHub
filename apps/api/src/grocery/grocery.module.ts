import { Module } from '@nestjs/common';
import { GroceryItemsController, GroceryListsController } from './grocery.controller.js';
import { GroceryService } from './grocery.service.js';

/** Phase 6 — grocery list generation, check-off, manual items (FEATURES Group F). */
@Module({
  controllers: [GroceryListsController, GroceryItemsController],
  providers: [GroceryService],
  exports: [GroceryService],
})
export class GroceryModule {}
