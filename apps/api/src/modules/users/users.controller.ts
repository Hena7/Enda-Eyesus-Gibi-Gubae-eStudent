import type {
  AdminUserDto,
  IssuedActivationCodeResponse,
  IssuedResetTokenResponse,
  PaginatedResponse,
} from '@estudent/contracts';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import { CreateUserDto, ListUsersQueryDto, UpdateUserStatusDto } from './users.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'List paginated user accounts (Super Admin only)' })
  list(@Query() query: ListUsersQueryDto): Promise<PaginatedResponse<AdminUserDto>> {
    return this.usersService.list(query);
  }

  @Post()
  @ApiOperation({ summary: 'Create user account with one-time activation code (Super Admin only)' })
  create(
    @Body() dto: CreateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<IssuedActivationCodeResponse> {
    return this.usersService.createUserWithActivation(dto, actor);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Activate, deactivate, or suspend user account (Super Admin only)' })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AdminUserDto> {
    return this.usersService.updateStatus(id, dto, actor);
  }

  @Post(':id/activation-code')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Re-issue one-time activation code (Super Admin only)' })
  reissueActivationCode(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<IssuedActivationCodeResponse> {
    return this.usersService.reissueActivationCode(id, actor);
  }

  @Post(':id/password-reset-token')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Issue admin-assisted one-time password reset token (Super Admin only)',
  })
  issueResetToken(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<IssuedResetTokenResponse> {
    return this.usersService.issuePasswordResetToken(id, actor);
  }

  @Post(':id/revoke-sessions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke all active refresh sessions and invalidate access tokens' })
  revokeSessions(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<{ revokedCount: number }> {
    return this.usersService.revokeAllSessions(id, actor);
  }
}
