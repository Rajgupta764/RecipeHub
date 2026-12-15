import { IsEnum, IsNotEmpty, IsString, IsUUID, MaxLength } from 'class-validator';
import { ReportTarget } from '../../generated/prisma/client.js';

/** D8 — POST /reports. One report per user per target (DB unique). */
export class CreateReportDto {
  @IsEnum(ReportTarget)
  targetType!: ReportTarget;

  @IsUUID()
  targetId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}
