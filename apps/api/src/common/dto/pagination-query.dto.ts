import type { PaginatedResponse, PaginationMeta } from '@estudent/contracts';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 20;
export const MAX_PAGE_LIMIT = 100;

/** Reusable bounded pagination and search query DTO for collection endpoints. */
export class PaginationQueryDto {
  @ApiPropertyOptional({ default: DEFAULT_PAGE, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = DEFAULT_PAGE;

  @ApiPropertyOptional({ default: DEFAULT_LIMIT, minimum: 1, maximum: MAX_PAGE_LIMIT })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_LIMIT)
  limit: number = DEFAULT_LIMIT;

  @ApiPropertyOptional({ description: 'Optional search term', maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder: 'asc' | 'desc' = 'desc';
}

/** Computes Prisma skip/take offsets from a validated PaginationQueryDto. */
export function getPaginationParams(query: Pick<PaginationQueryDto, 'page' | 'limit'>): {
  skip: number;
  take: number;
} {
  const page = Math.max(1, query.page);
  const take = Math.min(MAX_PAGE_LIMIT, Math.max(1, query.limit));
  return {
    skip: (page - 1) * take,
    take,
  };
}

/** Builds a standardized paginated API response envelope. */
export function buildPaginatedResponse<T>(
  data: T[],
  total: number,
  query: Pick<PaginationQueryDto, 'page' | 'limit'>,
): PaginatedResponse<T> {
  const limit = Math.min(MAX_PAGE_LIMIT, Math.max(1, query.limit));
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
  const meta: PaginationMeta = {
    page: Math.max(1, query.page),
    limit,
    total,
    totalPages,
  };
  return { data, meta };
}
