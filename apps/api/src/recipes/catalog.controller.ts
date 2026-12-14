import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '@nestjs/authentication';
import { RecipesService } from './recipes.service.js';

@ApiTags('catalog')
@Public()
@Controller('catalog')
export class CatalogController {
  constructor(private readonly recipes: RecipesService) {}

  /** Categories + cuisines for forms/filters, plus home-page stats. */
  @Get()
  getCatalog() {
    return this.recipes.catalog();
  }
}

@ApiTags('ingredients')
@Public()
@Controller('ingredients')
export class IngredientsController {
  constructor(private readonly recipes: RecipesService) {}

  /** Typeahead: catalog + alias matches (C5 support, used by the recipe form). */
  @Get()
  search(@Query('q') q?: string) {
    return this.recipes.searchIngredients(q);
  }
}
