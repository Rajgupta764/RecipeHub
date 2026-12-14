import { Module } from '@nestjs/common';
import { CatalogController, IngredientsController } from './catalog.controller.js';
import { RecipesController } from './recipes.controller.js';
import { RecipesService } from './recipes.service.js';

@Module({
  controllers: [RecipesController, CatalogController, IngredientsController],
  providers: [RecipesService],
  exports: [RecipesService],
})
export class RecipesModule {}
