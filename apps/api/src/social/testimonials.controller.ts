import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '@nestjs/authentication';
import { TestimonialsService, type TestimonialView } from './testimonials.service.js';

@ApiTags('testimonials')
@Controller('testimonials')
export class TestimonialsController {
  constructor(private readonly testimonials: TestimonialsService) {}

  /** Public home testimonials — real 4★+ reviews from real cooks. */
  @Public()
  @Get()
  list(): Promise<TestimonialView[]> {
    return this.testimonials.list();
  }
}
