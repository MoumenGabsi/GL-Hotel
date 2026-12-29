import { IsBoolean } from 'class-validator';

export class StaffStatusDto {
  @IsBoolean()
  isActive!: boolean;
}
