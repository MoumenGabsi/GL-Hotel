import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../../common/validation.js';

export class CreateStaffDto {
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nom!: string;

  @Trim()
  @IsEmail()
  email!: string;
}
