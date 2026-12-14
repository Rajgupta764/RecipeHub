import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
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
import { diskStorage } from 'multer';
import type { Express } from 'express';
import type { User } from '../auth/auth-types.js';
import { CreateRecipeDto } from './dto/create-recipe.dto.js';
import { ListRecipesQueryDto } from './dto/list-recipes.query.js';
import { UpdateRecipeDto } from './dto/update-recipe.dto.js';
import { RecipesService } from './recipes.service.js';

const COVERS_DIR = join(process.cwd(), 'uploads', 'covers');
mkdirSync(COVERS_DIR, { recursive: true });

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

@ApiTags('recipes')
@ApiBearerAuth()
@Controller('recipes')
export class RecipesController {
  constructor(private readonly recipes: RecipesService) {}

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
    if (coverImageUrl?.startsWith('/uploads/covers/')) {
      const oldPath = join(process.cwd(), coverImageUrl);
      if (existsSync(oldPath)) {
        try {
          unlinkSync(oldPath);
        } catch {
          // best effort: a stale file is harmless
        }
      }
    }
  }

  @Post(':id/cover')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: COVERS_DIR,
        filename: (_req, file, cb) => {
          const ext = ALLOWED_IMAGE_TYPES[file.mimetype];
          cb(null, `${randomUUID()}${ext}`);
        },
      }),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        if (!ALLOWED_IMAGE_TYPES[file.mimetype]) {
          cb(new BadRequestException('Only jpeg, png or webp images are allowed'), false);
          return;
        }
        cb(null, true);
      },
    }),
  )
  async uploadCover(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<{ coverImageUrl: string }> {
    if (!file) throw new BadRequestException('File is required');
    const coverImageUrl = `/uploads/covers/${file.filename}`;
    const { previousUrl } = await this.recipes.setCover(user.id, id, coverImageUrl);
    if (previousUrl?.startsWith('/uploads/covers/')) {
      const oldPath = join(process.cwd(), previousUrl);
      if (existsSync(oldPath)) {
        try {
          unlinkSync(oldPath);
        } catch {
          // best effort
        }
      }
    }
    return { coverImageUrl };
  }
}
