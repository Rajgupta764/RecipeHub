import { PartialType } from '@nestjs/swagger';
import { CreateRecipeDto } from './create-recipe.dto.js';

/** PATCH /recipes/:id — every field optional; ingredients/instructions replace atomically when present. */
export class UpdateRecipeDto extends PartialType(CreateRecipeDto) {}
