import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import {
  ActivateAccountDto,
  ChangePasswordDto,
  CompletePasswordResetDto,
  LoginDto,
  RefreshTokenDto,
  UpdatePreferencesDto,
} from './auth.dto';
import { AuthService, REFRESH_COOKIE_NAME } from './auth.service';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private extractMeta(req: Request) {
    return {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    };
  }

  private extractRefreshToken(req: Request, dto?: RefreshTokenDto): string | undefined {
    const cookies = req.cookies as Record<string, string | undefined> | undefined;
    return cookies?.[REFRESH_COOKIE_NAME] ?? dto?.refreshToken;
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Authenticate user and issue access + refresh session' })
  login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.authService.login(dto, this.extractMeta(req), res);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @ApiOperation({ summary: 'Rotate refresh session token and issue fresh access token' })
  refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authService.refresh(this.extractRefreshToken(req, dto), this.extractMeta(req), res);
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke current refresh session and clear cookie' })
  logout(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authService.logout(this.extractRefreshToken(req, dto), this.extractMeta(req), res);
  }

  @Public()
  @Post('activate')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Activate account using one-time code and set password' })
  activate(@Body() dto: ActivateAccountDto, @Req() req: Request) {
    return this.authService.activateAccount(dto, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Post('password/change')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change own password and revoke all active sessions' })
  changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authService.changePassword(user, dto, this.extractMeta(req), res);
  }

  @Public()
  @Post('password/reset-complete')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Complete admin-assisted password reset with one-time token' })
  resetComplete(@Body() dto: CompletePasswordResetDto, @Req() req: Request) {
    return this.authService.completeAdminPasswordReset(dto, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({ summary: 'Get authenticated user identity, role, and permissions' })
  getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.fromAuthenticatedUser(user);
  }

  @ApiBearerAuth()
  @Patch('me/preferences')
  @ApiOperation({ summary: 'Update preferred interface language (am or en)' })
  updatePreferences(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdatePreferencesDto) {
    return this.authService.updatePreferences(user.id, dto);
  }
}
