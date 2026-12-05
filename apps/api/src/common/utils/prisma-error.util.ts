import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

/** Translates Prisma unique/FK constraint errors into consistent HTTP exceptions. */
export function rethrowPrismaConstraintError(error: unknown, conflictMessage: string): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      throw new ConflictException(conflictMessage);
    }
    if (error.code === 'P2003') {
      throw new BadRequestException(
        'Referenced parent record does not exist or cannot be removed.',
      );
    }
  }
  throw error;
}
