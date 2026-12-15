import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '@nestjs/authentication';
import { SearchIngredientsDto } from './dto/search-ingredients.dto.js';
import { TextSearchQueryDto } from './dto/text-search.query.js';
import { SearchService } from './search.service.js';

@ApiTags('search')
@Public()
@Controller('search')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  /** "What's in My Kitchen?" — match %, missing lists, filters (FEATURES C1–C3). */
  @Post('ingredients')
  byIngredients(@Body() dto: SearchIngredientsDto) {
    return this.search.byIngredients(dto);
  }

  /** Text-only search: ts_rank + trigram fallback for typos (FEATURES C4). */
  @Get()
  textSearch(@Query() query: TextSearchQueryDto) {
    return this.search.textSearch(query);
  }
}
