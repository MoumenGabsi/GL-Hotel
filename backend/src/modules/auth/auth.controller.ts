import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { UsersService } from '../users/users.service.js';
import {
  AuthGuard,
  type AuthenticatedRequest,
  readSessionToken,
} from './auth.guard.js';
import {
  AuthService,
  type NewSession,
  SESSION_COOKIE,
} from './auth.service.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly users: UsersService,
  ) {}

  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { user, session } = await this.auth.register(dto);
    setSessionCookie(res, session);
    return { user };
  }

  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { user, session } = await this.auth.login(dto);
    setSessionCookie(res, session);
    return { user };
  }

  @HttpCode(HttpStatus.OK)
  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(readSessionToken(req));
    res.clearCookie(SESSION_COOKIE, cookieOptions());
    return { message: 'Déconnecté.' };
  }

  @UseGuards(AuthGuard)
  @Get('me')
  me(@Req() req: AuthenticatedRequest) {
    return { user: this.users.toSafeUser(req.user) };
  }

  @HttpCode(HttpStatus.OK)
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto.email);
  }

  @HttpCode(HttpStatus.OK)
  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto.token, dto.nouveauMotDePasse);
  }
}

function setSessionCookie(res: Response, session: NewSession): void {
  res.cookie(SESSION_COOKIE, session.token, {
    ...cookieOptions(),
    ...(session.persistent && { expires: session.expiresAt }),
  });
}

/** Scripts cannot read the cookie, and other sites cannot send it with a POST. */
function cookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  };
}
