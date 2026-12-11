import { ArgumentsHost, BadRequestException, Catch, ConflictException, NotFoundException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '@prisma/client';

/** Database errors a user can cause become a clear answer instead of "Internal server error". */
@Catch(Prisma.PrismaClientKnownRequestError, Prisma.PrismaClientValidationError)
export class PrismaErrorsFilter extends BaseExceptionFilter {
  catch(error: Prisma.PrismaClientKnownRequestError | Prisma.PrismaClientValidationError, host: ArgumentsHost) {
    // A required filter was missing or a value (date, id, number) could not be read: the caller's mistake.
    // The raw Prisma message names tables and columns, so it is never sent to the client.
    if (error instanceof Prisma.PrismaClientValidationError) {
      return super.catch(new BadRequestException('Missing or invalid request parameters'), host);
    }
    // P2025: the row to change does not exist, or belongs to another school
    if (error.code === 'P2025') return super.catch(new NotFoundException('Record not found'), host);
    // P2002: a value that must be unique is taken
    if (error.code === 'P2002') {
      return super.catch(new ConflictException('A record with these details already exists'), host);
    }
    // P2003: points at a record that does not exist
    if (error.code === 'P2003') return super.catch(new BadRequestException('A related record does not exist'), host);
    return super.catch(error, host);
  }
}
