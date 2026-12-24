import { Module } from '@nestjs/common';
import { IngredientResolverService } from './ingredient-resolver.service.js';
import { SearchController } from './search.controller.js';
import { SearchService } from './search.service.js';

@Module({
  controllers: [SearchController],
  providers: [SearchService, IngredientResolverService],
  exports: [SearchService],
})
export class SearchModule {}
