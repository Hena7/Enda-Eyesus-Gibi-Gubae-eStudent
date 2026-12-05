import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { UserStatus } from '@prisma/client';
import { ExtractJwt, Strategy } from 'passport-jwt';

import type {
  AuthenticatedUser,
  JwtAccessPayload,
} from '../../common/types/authenticated-user.type';
import type { EnvConfig } from '../../config/env.validation';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService<EnvConfig, true>,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get('JWT_ACCESS_SECRET', { infer: true }),
    });
  }

  async validate(payload: JwtAccessPayload): Promise<AuthenticatedUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        role: {
          include: {
            rolePermissions: {
              include: { permission: true },
            },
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

    if (!user || user.status !== UserStatus.ACTIVE || user.tokenVersion !== payload.tv) {
      throw new UnauthorizedException('Session is invalid or account is inactive.');
    }

    return {
      id: user.id,
      username: user.username,
      email: user.email,
      phone: user.phone,
      roleCode: user.role.code,
      status: user.status,
      preferredLocale: user.preferredLocale,
      tokenVersion: user.tokenVersion,
      permissions: user.role.rolePermissions.map((rp) => rp.permission.code),
      lastLoginAt: user.lastLoginAt,
      studentProfile: user.studentProfile,
      teacherProfile: user.teacherProfile,
    };
  }
}
