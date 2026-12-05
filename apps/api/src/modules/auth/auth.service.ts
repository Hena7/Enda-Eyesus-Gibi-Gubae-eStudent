import type { AuthSessionResponse, AuthUserDto } from '@estudent/contracts';
import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserStatus, type Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { CookieOptions, Response } from 'express';

import type {
  AuthenticatedUser,
  JwtAccessPayload,
} from '../../common/types/authenticated-user.type';
import {
  generateOpaqueToken,
  hashIpAddress,
  hashPassword,
  hashSecretToken,
  normalizeIdentifier,
  verifyPassword,
} from '../../common/utils/crypto.util';
import type { EnvConfig } from '../../config/env.validation';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type {
  ActivateAccountDto,
  ChangePasswordDto,
  CompletePasswordResetDto,
  LoginDto,
  UpdatePreferencesDto,
} from './auth.dto';

export const REFRESH_COOKIE_NAME = 'estudent_refresh_token';

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class AuthService {
  private readonly pepper: string;
  private readonly accessTtlSeconds: number;
  private readonly refreshTtlDays: number;
  private readonly cookieOptionsBase: CookieOptions;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly auditService: AuditService,
  ) {
    this.pepper = this.configService.get('TOKEN_HASH_PEPPER', { infer: true });
    this.accessTtlSeconds = this.configService.get('JWT_ACCESS_TTL_SECONDS', { infer: true });
    this.refreshTtlDays = this.configService.get('REFRESH_TOKEN_TTL_DAYS', { infer: true });
    const domain = this.configService.get('COOKIE_DOMAIN', { infer: true });

    this.cookieOptionsBase = {
      httpOnly: true,
      secure: this.configService.get('COOKIE_SECURE', { infer: true }),
      sameSite: this.configService.get('COOKIE_SAME_SITE', { infer: true }),
      path: '/api/v1/auth',
      ...(domain ? { domain } : {}),
    };
  }

  private async findUserByIdentifier(identifier: string) {
    const normalized = normalizeIdentifier(identifier);
    return this.prisma.user.findFirst({
      where: {
        OR: [
          { phone: normalized },
          { email: { equals: normalized, mode: 'insensitive' } },
          { username: { equals: normalized, mode: 'insensitive' } },
        ],
      },
      include: {
        role: {
          include: {
            rolePermissions: { include: { permission: true } },
          },
        },
        studentProfile: {
          select: {
            id: true,
            studentCode: true,
            firstNameEn: true,
            lastNameEn: true,
            firstNameAm: true,
            lastNameAm: true,
            enrollmentStatus: true,
          },
        },
        teacherProfile: {
          select: {
            id: true,
            teacherCode: true,
            titleEn: true,
            titleAm: true,
            firstNameEn: true,
            lastNameEn: true,
            firstNameAm: true,
            lastNameAm: true,
            employmentStatus: true,
          },
        },
      },
    });
  }

  private toAuthUserDto(user: {
    id: string;
    username: string | null;
    email: string | null;
    phone: string | null;
    status: UserStatus;
    preferredLocale: 'am' | 'en';
    lastLoginAt: Date | null;
    role: {
      code: 'SUPER_ADMIN' | 'TEACHER' | 'STUDENT';
      rolePermissions: Array<{ permission: { code: string } }>;
    };
    studentProfile: AuthUserDto['studentProfile'];
    teacherProfile: AuthUserDto['teacherProfile'];
  }): AuthUserDto {
    return {
      id: user.id,
      username: user.username,
      email: user.email,
      phone: user.phone,
      roleCode: user.role.code,
      status: user.status,
      preferredLocale: user.preferredLocale,
      permissions: user.role.rolePermissions.map((rp) => rp.permission.code),
      lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
      studentProfile: user.studentProfile,
      teacherProfile: user.teacherProfile,
    };
  }

  fromAuthenticatedUser(user: AuthenticatedUser): AuthUserDto {
    return {
      id: user.id,
      username: user.username,
      email: user.email,
      phone: user.phone,
      roleCode: user.roleCode,
      status: user.status,
      preferredLocale: user.preferredLocale,
      permissions: user.permissions,
      lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
      studentProfile: user.studentProfile,
      teacherProfile: user.teacherProfile,
    };
  }

  private signAccessToken(
    userId: string,
    role: 'SUPER_ADMIN' | 'TEACHER' | 'STUDENT',
    tokenVersion: number,
  ): string {
    const payload: JwtAccessPayload = {
      sub: userId,
      role,
      tv: tokenVersion,
      jti: randomUUID(),
    };
    return this.jwtService.sign(payload);
  }

  private setRefreshCookie(res: Response, rawToken: string, expiresAt: Date): void {
    res.cookie(REFRESH_COOKIE_NAME, rawToken, {
      ...this.cookieOptionsBase,
      expires: expiresAt,
    });
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE_NAME, this.cookieOptionsBase);
  }

  async login(
    dto: LoginDto,
    meta: RequestMeta,
    res: Response,
  ): Promise<AuthSessionResponse & { refreshToken: string }> {
    const user = await this.findUserByIdentifier(dto.identifier);

    if (!user || user.status !== UserStatus.ACTIVE || !user.passwordHash) {
      await this.auditService.record({
        actorUserId: user?.id ?? null,
        actorRole: user?.role.code ?? null,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'User',
        entityId: user?.id ?? null,
        reason: !user ? 'UNKNOWN_ACCOUNT' : 'INACTIVE_OR_UNACTIVATED',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      throw new UnauthorizedException('Invalid credentials.');
    }

    const passwordValid = await verifyPassword(user.passwordHash, dto.password);
    if (!passwordValid) {
      await this.auditService.record({
        actorUserId: user.id,
        actorRole: user.role.code,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        reason: 'INVALID_PASSWORD',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      throw new UnauthorizedException('Invalid credentials.');
    }

    const rawRefreshToken = generateOpaqueToken(32);
    const tokenHash = hashSecretToken(rawRefreshToken, this.pepper);
    const tokenFamilyId = randomUUID();
    const expiresAt = new Date(Date.now() + this.refreshTtlDays * 24 * 60 * 60 * 1000);
    const loginTime = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.refreshSession.create({
        data: {
          userId: user.id,
          tokenFamilyId,
          tokenHash,
          userAgent: meta.userAgent ? meta.userAgent.slice(0, 512) : null,
          ipHash: hashIpAddress(meta.ipAddress, this.pepper),
          expiresAt,
        },
      });

      await tx.user.update({
        where: { id: user.id },
        data: { lastLoginAt: loginTime },
      });

      await this.auditService.record(
        {
          actorUserId: user.id,
          actorRole: user.role.code,
          action: 'AUTH_LOGIN_SUCCESS',
          entityType: 'User',
          entityId: user.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
    });

    this.setRefreshCookie(res, rawRefreshToken, expiresAt);

    const accessToken = this.signAccessToken(user.id, user.role.code, user.tokenVersion);
    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresInSeconds: this.accessTtlSeconds,
      user: this.toAuthUserDto({ ...user, lastLoginAt: loginTime }),
    };
  }

  async refresh(
    rawRefreshToken: string | undefined,
    meta: RequestMeta,
    res: Response,
  ): Promise<AuthSessionResponse & { refreshToken: string }> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token is required.');
    }

    const tokenHash = hashSecretToken(rawRefreshToken, this.pepper);
    const session = await this.prisma.refreshSession.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            role: {
              include: { rolePermissions: { include: { permission: true } } },
            },
            studentProfile: {
              select: {
                id: true,
                studentCode: true,
                firstNameEn: true,
                lastNameEn: true,
                firstNameAm: true,
                lastNameAm: true,
                enrollmentStatus: true,
              },
            },
            teacherProfile: {
              select: {
                id: true,
                teacherCode: true,
                titleEn: true,
                titleAm: true,
                firstNameEn: true,
                lastNameEn: true,
                firstNameAm: true,
                lastNameAm: true,
                employmentStatus: true,
              },
            },
          },
        },
      },
    });

    if (!session) {
      this.clearRefreshCookie(res);
      throw new UnauthorizedException('Invalid refresh session.');
    }

    // Reuse detection: if an already-revoked refresh token is replayed, revoke its entire family
    if (session.revokedAt !== null) {
      await this.prisma.$transaction(async (tx) => {
        await tx.refreshSession.updateMany({
          where: { tokenFamilyId: session.tokenFamilyId, revokedAt: null },
          data: { revokedAt: new Date(), revokedReason: 'TOKEN_REUSE_DETECTED' },
        });
        await this.auditService.record(
          {
            actorUserId: session.userId,
            actorRole: session.user.role.code,
            action: 'AUTH_REFRESH_TOKEN_REUSE_DETECTED',
            entityType: 'RefreshSession',
            entityId: session.tokenFamilyId,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          },
          tx,
        );
      });
      this.clearRefreshCookie(res);
      throw new UnauthorizedException('Refresh session revoked due to token reuse.');
    }

    if (session.expiresAt <= new Date() || session.user.status !== UserStatus.ACTIVE) {
      await this.prisma.refreshSession.update({
        where: { id: session.id },
        data: { revokedAt: new Date(), revokedReason: 'EXPIRED_OR_INACTIVE' },
      });
      this.clearRefreshCookie(res);
      throw new UnauthorizedException('Refresh session expired or account inactive.');
    }

    const nextRawToken = generateOpaqueToken(32);
    const nextTokenHash = hashSecretToken(nextRawToken, this.pepper);
    const nextExpiresAt = new Date(Date.now() + this.refreshTtlDays * 24 * 60 * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      const nextSession = await tx.refreshSession.create({
        data: {
          userId: session.userId,
          tokenFamilyId: session.tokenFamilyId,
          tokenHash: nextTokenHash,
          userAgent: meta.userAgent ? meta.userAgent.slice(0, 512) : null,
          ipHash: hashIpAddress(meta.ipAddress, this.pepper),
          expiresAt: nextExpiresAt,
        },
      });

      await tx.refreshSession.update({
        where: { id: session.id },
        data: {
          revokedAt: new Date(),
          revokedReason: 'ROTATED',
          replacedBySessionId: nextSession.id,
        },
      });
    });

    this.setRefreshCookie(res, nextRawToken, nextExpiresAt);
    const accessToken = this.signAccessToken(
      session.user.id,
      session.user.role.code,
      session.user.tokenVersion,
    );

    return {
      accessToken,
      refreshToken: nextRawToken,
      expiresInSeconds: this.accessTtlSeconds,
      user: this.toAuthUserDto(session.user),
    };
  }

  async logout(
    rawRefreshToken: string | undefined,
    meta: RequestMeta,
    res: Response,
  ): Promise<{ success: true }> {
    if (rawRefreshToken) {
      const tokenHash = hashSecretToken(rawRefreshToken, this.pepper);
      const existing = await this.prisma.refreshSession.findUnique({ where: { tokenHash } });
      if (existing && existing.revokedAt === null) {
        await this.prisma.$transaction(async (tx) => {
          await tx.refreshSession.update({
            where: { id: existing.id },
            data: { revokedAt: new Date(), revokedReason: 'LOGOUT' },
          });
          await this.auditService.record(
            {
              actorUserId: existing.userId,
              action: 'AUTH_LOGOUT',
              entityType: 'RefreshSession',
              entityId: existing.id,
              ipAddress: meta.ipAddress,
              userAgent: meta.userAgent,
            },
            tx,
          );
        });
      }
    }

    this.clearRefreshCookie(res);
    return { success: true };
  }

  async activateAccount(dto: ActivateAccountDto, meta: RequestMeta): Promise<{ success: true }> {
    const user = await this.findUserByIdentifier(dto.identifier);
    if (!user || user.status !== UserStatus.PENDING_ACTIVATION) {
      throw new BadRequestException('Invalid or expired activation details.');
    }

    const latestCode = await this.prisma.activationCode.findFirst({
      where: {
        userId: user.id,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!latestCode || latestCode.attempts >= latestCode.maxAttempts) {
      throw new BadRequestException('Invalid or expired activation details.');
    }

    const candidateHash = hashSecretToken(dto.activationCode.trim().toUpperCase(), this.pepper);
    if (candidateHash !== latestCode.codeHash) {
      await this.prisma.activationCode.update({
        where: { id: latestCode.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('Invalid or expired activation details.');
    }

    const passwordHash = await hashPassword(dto.newPassword);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.activationCode.update({
        where: { id: latestCode.id },
        data: { usedAt: now },
      });

      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          status: UserStatus.ACTIVE,
          activatedAt: now,
          tokenVersion: { increment: 1 },
        },
      });

      await this.auditService.record(
        {
          actorUserId: user.id,
          actorRole: user.role.code,
          action: 'AUTH_ACCOUNT_ACTIVATED',
          entityType: 'User',
          entityId: user.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
    });

    return { success: true };
  }

  async changePassword(
    actor: AuthenticatedUser,
    dto: ChangePasswordDto,
    meta: RequestMeta,
    res: Response,
  ): Promise<{ success: true }> {
    const user = await this.prisma.user.findUnique({ where: { id: actor.id } });
    if (!user || !user.passwordHash || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Account cannot change password.');
    }

    const matches = await verifyPassword(user.passwordHash, dto.currentPassword);
    if (!matches) {
      throw new BadRequestException('Current password is incorrect.');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('New password must be different from the current password.');
    }

    const nextHash = await hashPassword(dto.newPassword);
    await this.revokeSessionsAndSetPassword(
      actor.id,
      actor.roleCode,
      nextHash,
      'PASSWORD_CHANGED',
      meta,
    );
    this.clearRefreshCookie(res);
    return { success: true };
  }

  async completeAdminPasswordReset(
    dto: CompletePasswordResetDto,
    meta: RequestMeta,
  ): Promise<{ success: true }> {
    const user = await this.findUserByIdentifier(dto.identifier);
    if (!user || user.status === UserStatus.INACTIVE || user.status === UserStatus.SUSPENDED) {
      throw new BadRequestException('Invalid or expired password reset token.');
    }

    const tokenHash = hashSecretToken(dto.resetToken.trim(), this.pepper);
    const resetRecord = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    if (
      !resetRecord ||
      resetRecord.userId !== user.id ||
      resetRecord.usedAt !== null ||
      resetRecord.expiresAt <= new Date()
    ) {
      throw new BadRequestException('Invalid or expired password reset token.');
    }

    const nextHash = await hashPassword(dto.newPassword);
    await this.prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.update({
        where: { id: resetRecord.id },
        data: { usedAt: new Date() },
      });
      await this.applyPasswordAndRevokeTx(
        tx,
        user.id,
        user.role.code,
        nextHash,
        'ADMIN_ASSISTED_RESET',
        meta,
        user.status === UserStatus.PENDING_ACTIVATION,
      );
    });

    return { success: true };
  }

  private async revokeSessionsAndSetPassword(
    userId: string,
    roleCode: string,
    passwordHash: string,
    reason: string,
    meta: RequestMeta,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.applyPasswordAndRevokeTx(tx, userId, roleCode, passwordHash, reason, meta, false);
    });
  }

  private async applyPasswordAndRevokeTx(
    tx: Prisma.TransactionClient,
    userId: string,
    roleCode: string,
    passwordHash: string,
    reason: string,
    meta: RequestMeta,
    activatePending: boolean,
  ): Promise<void> {
    await tx.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        tokenVersion: { increment: 1 },
        ...(activatePending ? { status: UserStatus.ACTIVE, activatedAt: new Date() } : {}),
      },
    });

    await tx.refreshSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });

    await this.auditService.record(
      {
        actorUserId: userId,
        actorRole: roleCode,
        action: `AUTH_${reason}`,
        entityType: 'User',
        entityId: userId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx,
    );
  }

  async updatePreferences(
    userId: string,
    dto: UpdatePreferencesDto,
  ): Promise<{ preferredLocale: 'am' | 'en' }> {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { preferredLocale: dto.preferredLocale },
      select: { preferredLocale: true },
    });
    return updated;
  }
}
