import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';

export class LoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  @Length(1, 128)
  motDePasse!: string;

  /** "Remember me": a longer session that survives closing the browser. */
  @IsOptional()
  @IsBoolean()
  seSouvenir?: boolean;
}
