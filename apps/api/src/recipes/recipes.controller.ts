import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Authenticate, CurrentUser, Public } from '@nestjs/authentication';
import type { Express } from 'express';
import type { User } from '../auth/auth-types.js';
import { IMAGE_UPLOAD_OPTIONS } from '../storage/image-upload.js';
import { StorageService } from '../storage/storage.service.js';
import { CreateRecipeDto } from './dto/create-recipe.dto.js';
import { ListRecipesQueryDto } from './dto/list-recipes.query.js';
import { UpdateRecipeDto } from './dto/update-recipe.dto.js';
import { RecipesService } from './recipes.service.js';

@ApiTags('recipes')
@ApiBearerAuth()
@Controller('recipes')
export class RecipesController {
  constructor(
    private readonly recipes: RecipesService,
    private readonly storage: StorageService,
  ) {}

  @Public()
  @Get()
  list(@Query() query: ListRecipesQueryDto) {
    return this.recipes.list(query);
  }

  @Post()
  create(@CurrentUser() user: User, @Body() dto: CreateRecipeDto) {
    return this.recipes.create(user.id, dto);
  }

  /** Detail by id or slug — private recipes answer 404 to non-owners. */
  @Authenticate({ optional: true })
  @Get(':idOrSlug')
  detail(@Param('idOrSlug') idOrSlug: string, @CurrentUser() viewer: User | null) {
    return this.recipes.getDetail(idOrSlug, viewer);
  }

  @Patch(':id')
  update(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: UpdateRecipeDto) {
    return this.recipes.update(user.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    const { coverImageUrl } = await this.recipes.remove(user.id, id);
    await this.storage.removeImage(coverImageUrl);
  }

  @Post(':id/cover')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', IMAGE_UPLOAD_OPTIONS))
  async uploadCover(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<{ coverImageUrl: string }> {
    if (!file) throw new BadRequestException('File is required');
    const coverImageUrl = await this.storage.saveImage(file, 'covers', 'cover');
    let previousUrl: string | null | undefined;
    try {
      ({ previousUrl } = await this.recipes.setCover(user.id, id, coverImageUrl));
    } catch (error) {
      await this.storage.removeImage(coverImageUrl);
      throw error;
    }
    await this.storage.removeImage(previousUrl);
    return { coverImageUrl };
  }
}
