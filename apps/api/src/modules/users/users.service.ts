import type {
  AdminUserDto,
  IssuedActivationCodeResponse,
  IssuedResetTokenResponse,
  PaginatedResponse,
} from '@estudent/contracts';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, UserStatus } from '@prisma/client';

import { buildPaginatedResponse, getPaginationParams } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import {
  generateActivationCode,
  generateOpaqueToken,
  hashSecretToken,
  normalizeIdentifier,
} from '../../common/utils/crypto.util';
import type { EnvConfig } from '../../config/env.validation';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { CreateUserDto, ListUsersQueryDto, UpdateUserStatusDto } from './users.dto';

const ACTIVATION_TTL_HOURS = 72;
const RESET_TTL_HOURS = 24;

@Injectable()
export class UsersService {
  private readonly pepper: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly auditService: AuditService,
  ) {
    this.pepper = this.configService.get('TOKEN_HASH_PEPPER', { infer: true });
  }

  private toAdminUserDto(user: {
    id: string;
    username: string | null;
    email: string | null;
    phone: string | null;
    status: UserStatus;
    preferredLocale: 'am' | 'en';
    lastLoginAt: Date | null;
    activatedAt: Date | null;
    deactivatedAt: Date | null;
    createdAt: Date;
    role: { code: 'SUPER_ADMIN' | 'TEACHER' | 'STUDENT' };
    _count?: { refreshSessions: number };
  }): AdminUserDto {
    return {
      id: user.id,
      username: user.username,
      email: user.email,
      phone: user.phone,
      roleCode: user.role.code,
      status: user.status,
      preferredLocale: user.preferredLocale,
      lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
      activatedAt: user.activatedAt ? user.activatedAt.toISOString() : null,
      deactivatedAt: user.deactivatedAt ? user.deactivatedAt.toISOString() : null,
      createdAt: user.createdAt.toISOString(),
      activeSessionCount: user._count?.refreshSessions ?? 0,
    };
  }

  async list(query: ListUsersQueryDto): Promise<PaginatedResponse<AdminUserDto>> {
    const { skip, take } = getPaginationParams(query);
    const now = new Date();
    const where: Prisma.UserWhereInput = {};

    if (query.roleCode) {
      where.role = { code: query.roleCode };
    }
    if (query.status) {
      where.status = query.status;
    }
    if (query.search) {
      where.OR = [
        { username: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
        { phone: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        include: {
          role: { select: { code: true } },
          _count: {
            select: {
              refreshSessions: {
                where: { revokedAt: null, expiresAt: { gt: now } },
              },
            },
          },
        },
        orderBy: { createdAt: query.sortOrder },
        skip,
        take,
      }),
      this.prisma.user.count({ where }),
    ]);

    return buildPaginatedResponse(
      users.map((u) => this.toAdminUserDto(u)),
      total,
      query,
    );
  }

  async createUserWithActivation(
    dto: CreateUserDto,
    actor: AuthenticatedUser,
  ): Promise<IssuedActivationCodeResponse> {
    const normalizedPhone = dto.phone ? normalizeIdentifier(dto.phone) : null;
    const normalizedEmail = dto.email ? normalizeIdentifier(dto.email) : null;
    const normalizedUsername = dto.username ? normalizeIdentifier(dto.username) : null;

    if (!normalizedPhone && !normalizedEmail && !normalizedUsername) {
      throw new BadRequestException(
        'At least one identifier (username, email, or phone) is required.',
      );
    }

    const role = await this.prisma.role.findUnique({ where: { code: dto.roleCode } });
    if (!role) {
      throw new BadRequestException(`Role ${dto.roleCode} is not configured.`);
    }

    const rawCode = generateActivationCode(10);
    const codeHash = hashSecretToken(rawCode, this.pepper);
    const expiresAt = new Date(Date.now() + ACTIVATION_TTL_HOURS * 60 * 60 * 1000);

    try {
      const createdUser = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            roleId: role.id,
            phone: normalizedPhone,
            email: normalizedEmail,
            username: normalizedUsername,
            status: UserStatus.PENDING_ACTIVATION,
            preferredLocale: dto.preferredLocale ?? 'am',
          },
          include: { role: { select: { code: true } } },
        });

        await tx.activationCode.create({
          data: {
            userId: user.id,
            codeHash,
            expiresAt,
            createdById: actor.id,
          },
        });

        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'USER_CREATED',
            entityType: 'User',
            entityId: user.id,
            afterJson: {
              roleCode: dto.roleCode,
              username: normalizedUsername,
              email: normalizedEmail,
              phone: normalizedPhone,
            },
          },
          tx,
        );

        return user;
      });

      return {
        user: this.toAdminUserDto(createdUser),
        activationCode: rawCode,
        expiresAt: expiresAt.toISOString(),
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A user with this username, email, or phone already exists.');
      }
      throw error;
    }
  }

  async updateStatus(
    targetUserId: string,
    dto: UpdateUserStatusDto,
    actor: AuthenticatedUser,
  ): Promise<AdminUserDto> {
    if (dto.status === UserStatus.PENDING_ACTIVATION) {
      throw new BadRequestException('Cannot manually revert an account to PENDING_ACTIVATION.');
    }

    if (targetUserId === actor.id && dto.status !== UserStatus.ACTIVE) {
      throw new BadRequestException(
        'You cannot deactivate or suspend your own active Super Admin account.',
      );
    }

    const existing = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      include: { role: { select: { code: true } } },
    });
    if (!existing) {
      throw new NotFoundException('User not found.');
    }

    if (dto.status === UserStatus.ACTIVE && !existing.passwordHash) {
      throw new BadRequestException(
        'Cannot mark account ACTIVE before password is set; issue an activation code or reset token instead.',
      );
    }

    const now = new Date();
    const isDisabling = dto.status !== UserStatus.ACTIVE;

    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: targetUserId },
        data: {
          status: dto.status,
          deactivatedAt: isDisabling ? now : null,
          ...(isDisabling ? { tokenVersion: { increment: 1 } } : {}),
        },
        include: { role: { select: { code: true } } },
      });

      if (isDisabling) {
        await tx.refreshSession.updateMany({
          where: { userId: targetUserId, revokedAt: null },
          data: { revokedAt: now, revokedReason: `ACCOUNT_${dto.status}` },
        });
      }

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'USER_STATUS_UPDATED',
          entityType: 'User',
          entityId: targetUserId,
          beforeJson: { status: existing.status },
          afterJson: { status: dto.status },
          reason: dto.reason,
        },
        tx,
      );

      return user;
    });

    return this.toAdminUserDto(updated);
  }

  async reissueActivationCode(
    targetUserId: string,
    actor: AuthenticatedUser,
  ): Promise<IssuedActivationCodeResponse> {
    const existing = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      include: { role: { select: { code: true } } },
    });
    if (!existing) {
      throw new NotFoundException('User not found.');
    }
    if (existing.status !== UserStatus.PENDING_ACTIVATION) {
      throw new BadRequestException(
        'Activation codes can only be issued for PENDING_ACTIVATION accounts; use password reset token for active users.',
      );
    }

    const rawCode = generateActivationCode(10);
    const codeHash = hashSecretToken(rawCode, this.pepper);
    const expiresAt = new Date(Date.now() + ACTIVATION_TTL_HOURS * 60 * 60 * 1000);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.activationCode.updateMany({
        where: { userId: targetUserId, usedAt: null },
        data: { usedAt: now },
      });

      await tx.activationCode.create({
        data: {
          userId: targetUserId,
          codeHash,
          expiresAt,
          createdById: actor.id,
        },
      });

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'USER_ACTIVATION_CODE_ISSUED',
          entityType: 'User',
          entityId: targetUserId,
        },
        tx,
      );
    });

    return {
      user: this.toAdminUserDto(existing),
      activationCode: rawCode,
      expiresAt: expiresAt.toISOString(),
    };
  }

  async issuePasswordResetToken(
    targetUserId: string,
    actor: AuthenticatedUser,
  ): Promise<IssuedResetTokenResponse> {
    const existing = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!existing) {
      throw new NotFoundException('User not found.');
    }
    if (existing.status === UserStatus.INACTIVE || existing.status === UserStatus.SUSPENDED) {
      throw new BadRequestException(
        'Cannot issue password reset token for deactivated or suspended account.',
      );
    }

    const rawToken = generateOpaqueToken(24);
    const tokenHash = hashSecretToken(rawToken, this.pepper);
    const expiresAt = new Date(Date.now() + RESET_TTL_HOURS * 60 * 60 * 1000);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.updateMany({
        where: { userId: targetUserId, usedAt: null },
        data: { usedAt: now },
      });

      await tx.passwordResetToken.create({
        data: {
          userId: targetUserId,
          tokenHash,
          issuedByAdminId: actor.id,
          expiresAt,
        },
      });

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'USER_ADMIN_PASSWORD_RESET_ISSUED',
          entityType: 'User',
          entityId: targetUserId,
        },
        tx,
      );
    });

    return {
      userId: targetUserId,
      resetToken: rawToken,
      expiresAt: expiresAt.toISOString(),
    };
  }

  async revokeAllSessions(
    targetUserId: string,
    actor: AuthenticatedUser,
  ): Promise<{ revokedCount: number }> {
    const existing = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!existing) {
      throw new NotFoundException('User not found.');
    }

    const now = new Date();
    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.refreshSession.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: now, revokedReason: 'ADMIN_REVOKED' },
      });

      await tx.user.update({
        where: { id: targetUserId },
        data: { tokenVersion: { increment: 1 } },
      });

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'USER_SESSIONS_REVOKED',
          entityType: 'User',
          entityId: targetUserId,
          afterJson: { revokedCount: updated.count },
        },
        tx,
      );

      return updated.count;
    });

    return { revokedCount: result };
  }
}
