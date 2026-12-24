import { IsIn } from 'class-validator';

/** PATCH /admin/reports/:id — triage a report. */
export class UpdateReportStatusDto {
  @IsIn(['REVIEWED', 'RESOLVED', 'DISMISSED'])
  status!: 'REVIEWED' | 'RESOLVED' | 'DISMISSED';
}
