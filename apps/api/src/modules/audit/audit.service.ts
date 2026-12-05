import type { AuditLogEntryDto, PaginatedResponse } from '@estudent/contracts';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';

import {
  buildPaginatedResponse,
  getPaginationParams,
  type PaginationQueryDto,
} from '../../common/dto/pagination-query.dto';
import { hashIpAddress } from '../../common/utils/crypto.util';
import type { EnvConfig } from '../../config/env.validation';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

const REDACTED_KEYS = new Set([
  'password',
  'newpassword',
  'currentpassword',
  'passwordhash',
  'activationcode',
  'codehash',
  'resettoken',
  'refreshtoken',
  'accesstoken',
  'tokenhash',
]);

function redactObject(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactObject(item));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = REDACTED_KEYS.has(k.toLowerCase()) ? '[REDACTED]' : redactObject(v);
    }
    return out;
  }
  return value;
}

export interface RecordAuditParams {
  actorUserId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  beforeJson?: unknown;
  afterJson?: unknown;
  reason?: string | null;
  requestId?: string | null;
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class AuditService {
  private readonly pepper: string;

  constructor(
    private readonly prisma: PrismaService,
    configService: ConfigService<EnvConfig, true>,
  ) {
    this.pepper = configService.get('TOKEN_HASH_PEPPER', { infer: true });
  }

  async record(params: RecordAuditParams, tx?: Prisma.TransactionClient): Promise<void> {
    const client = tx ?? this.prisma;
    const sanitizedBefore =
      params.beforeJson !== undefined
        ? (redactObject(params.beforeJson) as Prisma.InputJsonValue)
        : undefined;
    const sanitizedAfter =
      params.afterJson !== undefined
        ? (redactObject(params.afterJson) as Prisma.InputJsonValue)
        : undefined;

    await client.auditLog.create({
      data: {
        actorUserId: params.actorUserId ?? null,
        actorRole: params.actorRole ?? null,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        beforeJson: sanitizedBefore,
        afterJson: sanitizedAfter,
        reason: params.reason ?? null,
        requestId: params.requestId ?? null,
        ipHash: hashIpAddress(params.ipAddress, this.pepper),
        userAgent: params.userAgent ? params.userAgent.slice(0, 300) : null,
      },
    });
  }

  async listLogs(
    query: PaginationQueryDto & { action?: string; entityType?: string },
  ): Promise<PaginatedResponse<AuditLogEntryDto>> {
    const { skip, take } = getPaginationParams(query);
    const where: Prisma.AuditLogWhereInput = {};
    if (query.action) {
      where.action = query.action;
    }
    if (query.entityType) {
      where.entityType = query.entityType;
    }
    if (query.search) {
      where.OR = [
        { action: { contains: query.search, mode: 'insensitive' } },
        { entityType: { contains: query.search, mode: 'insensitive' } },
        { entityId: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: query.sortOrder },
        skip,
        take,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return buildPaginatedResponse(
      rows.map((row) => ({
        id: row.id,
        actorUserId: row.actorUserId,
        actorRole: row.actorRole,
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId,
        reason: row.reason,
        createdAt: row.createdAt.toISOString(),
      })),
      total,
      query,
    );
  }
}
