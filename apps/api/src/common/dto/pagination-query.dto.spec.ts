import {
  buildPaginatedResponse,
  getPaginationParams,
  MAX_PAGE_LIMIT,
  PaginationQueryDto,
} from './pagination-query.dto';

describe('Pagination helpers', () => {
  it('computes bounded skip and take values', () => {
    expect(getPaginationParams({ page: 1, limit: 20 })).toEqual({ skip: 0, take: 20 });
    expect(getPaginationParams({ page: 3, limit: 25 })).toEqual({ skip: 50, take: 25 });
    expect(getPaginationParams({ page: 0, limit: 999 })).toEqual({
      skip: 0,
      take: MAX_PAGE_LIMIT,
    });
  });

  it('builds pagination metadata accurately for empty and populated sets', () => {
    const query = new PaginationQueryDto();
    query.page = 2;
    query.limit = 10;

    expect(buildPaginatedResponse(['a', 'b'], 25, query)).toEqual({
      data: ['a', 'b'],
      meta: {
        page: 2,
        limit: 10,
        total: 25,
        totalPages: 3,
      },
    });

    expect(buildPaginatedResponse([], 0, query)).toEqual({
      data: [],
      meta: {
        page: 2,
        limit: 10,
        total: 0,
        totalPages: 0,
      },
    });
  });
});
