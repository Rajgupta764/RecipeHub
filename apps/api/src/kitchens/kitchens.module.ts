import { Module } from '@nestjs/common';
import { ReviewsModule } from '../reviews/reviews.module.js';
import { KitchensController } from './kitchens.controller.js';
import { KitchensService } from './kitchens.service.js';

/** Phase 9 — cloud kitchen browse/menu (leader feedback). */
@Module({
  imports: [ReviewsModule],
  controllers: [KitchensController],
  providers: [KitchensService],
  exports: [KitchensService],
})
export class KitchensModule {}
