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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Public } from '@nestjs/authentication';
import { diskStorage } from 'multer';
import type { Express } from 'express';
import type { User } from '../auth/auth-types.js';
import { CreateDishDto } from './dto/create-dish.dto.js';
import { CreateKitchenDto } from './dto/create-kitchen.dto.js';
import { UpdateDishDto } from './dto/update-dish.dto.js';
import { UpdateKitchenDto } from './dto/update-kitchen.dto.js';
import { KitchensService } from './kitchens.service.js';

const DISH_IMAGES_DIR = join(process.cwd(), 'uploads', 'dishes');
const KITCHEN_IMAGES_DIR = join(process.cwd(), 'uploads', 'kitchens');
mkdirSync(DISH_IMAGES_DIR, { recursive: true });
mkdirSync(KITCHEN_IMAGES_DIR, { recursive: true });

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function removeLocalUpload(url: string | null | undefined): void {
  if (!url?.startsWith('/uploads/')) return;
  const filePath = join(process.cwd(), url);
  if (existsSync(filePath)) {
    try {
      unlinkSync(filePath);
    } catch {
      // best effort: a stale file is harmless
    }
  }
}

/** P9 — cloud kitchen browse (public) + owner/admin menu management. */
@ApiTags('kitchens')
@Controller('kitchens')
export class KitchensController {
  constructor(private readonly kitchens: KitchensService) {}

  /** Public — all kitchens, open first, with dish counts + starting price. */
  @Public()
  @Get()
  list() {
    return this.kitchens.list();
  }

  /** Owner — kitchens I own, including unavailable dishes. Declared before `:slug`. */
  @ApiBearerAuth()
  @Get('mine')
  mine(@CurrentUser() user: User) {
    return this.kitchens.mine(user.id);
  }

  /** Public — one kitchen + its available menu. */
  @Public()
  @Get(':slug')
  detail(@Param('slug') slug: string) {
    return this.kitchens.detail(slug);
  }

  /** Any signed-in user — open a cloud kitchen (starts closed). */
  @ApiBearerAuth()
  @Post()
  createKitchen(@CurrentUser() user: User, @Body() body: CreateKitchenDto) {
    return this.kitchens.createKitchen(user, body);
  }

  /** Any signed-in user — upload a kitchen cover, returns its `/uploads/kitchens/...` URL. */
  @ApiBearerAuth()
  @Post('image')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: KITCHEN_IMAGES_DIR,
        filename: (_req, file, cb) => {
          const ext = ALLOWED_IMAGE_TYPES[file.mimetype];
          cb(null, `kitchen-${randomUUID()}${ext}`);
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
  uploadKitchenImage(@UploadedFile() file?: Express.Multer.File): { imageUrl: string } {
    if (!file) throw new BadRequestException('File is required');
    return { imageUrl: `/uploads/kitchens/${file.filename}` };
  }

  /** Owner or admin — update kitchen profile or open/close it. */
  @ApiBearerAuth()
  @Patch(':id')
  updateKitchen(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: UpdateKitchenDto,
  ) {
    return this.kitchens.updateKitchen(user, id, body);
  }

  /** Owner or admin — add a dish. */
  @ApiBearerAuth()
  @Post(':kitchenId/dishes')
  createDish(
    @CurrentUser() user: User,
    @Param('kitchenId') kitchenId: string,
    @Body() body: CreateDishDto,
  ) {
    return this.kitchens.createDish(user, kitchenId, body);
  }

  /** Owner or admin — upload a dish photo, returns its `/uploads/dishes/...` URL. */
  @ApiBearerAuth()
  @Post(':kitchenId/dishes/image')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: DISH_IMAGES_DIR,
        filename: (_req, file, cb) => {
          const ext = ALLOWED_IMAGE_TYPES[file.mimetype];
          cb(null, `dish-${randomUUID()}${ext}`);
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
  async uploadDishImage(
    @CurrentUser() user: User,
    @Param('kitchenId') kitchenId: string,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<{ imageUrl: string }> {
    if (!file) throw new BadRequestException('File is required');
    try {
      await this.kitchens.assertCanManage(user, kitchenId);
    } catch (err) {
      try {
        unlinkSync(join(DISH_IMAGES_DIR, file.filename));
      } catch {
        // best effort
      }
      throw err;
    }
    return { imageUrl: `/uploads/dishes/${file.filename}` };
  }

  /** Owner or admin — edit a dish. */
  @ApiBearerAuth()
  @Patch(':kitchenId/dishes/:dishId')
  updateDish(
    @CurrentUser() user: User,
    @Param('kitchenId') kitchenId: string,
    @Param('dishId') dishId: string,
    @Body() body: UpdateDishDto,
  ) {
    return this.kitchens.updateDish(user, kitchenId, dishId, body);
  }

  /** Owner or admin — delete a dish (past order items keep their snapshot). */
  @ApiBearerAuth()
  @Delete(':kitchenId/dishes/:dishId')
  @HttpCode(204)
  async removeDish(
    @CurrentUser() user: User,
    @Param('kitchenId') kitchenId: string,
    @Param('dishId') dishId: string,
  ): Promise<void> {
    const { imageUrl } = await this.kitchens.removeDish(user, kitchenId, dishId);
    removeLocalUpload(imageUrl);
  }
}
