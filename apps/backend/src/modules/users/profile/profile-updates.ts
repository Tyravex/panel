import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '@/prisma/prisma.service';
import type { ProfileResponse } from '@shared/types';

const namePattern = /^[\p{L}\p{M}][\p{L}\p{M}' -]*$/u;

function validateProfileName(value: unknown, field: string): string | null {
  if (value === null || value === '') {
    return null;
  }

  if (
    typeof value !== 'string' ||
    value.length > 80 ||
    value.trim() !== value ||
    !namePattern.test(value)
  ) {
    throw new BadRequestException(`Invalid ${field}`);
  }

  return value;
}

export async function updateAccountProfile(
  prisma: PrismaService,
  userId: number,
  input: unknown,
): Promise<ProfileResponse> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new BadRequestException('Invalid profile input');
  }

  const fields = input as Record<string, unknown>;
  const keys = Object.keys(fields);

  if (
    keys.length === 0 ||
    keys.some((key) => !['firstName', 'lastName'].includes(key))
  ) {
    throw new BadRequestException('Unexpected profile field');
  }

  const data: {
    firstName?: string | null;
    lastName?: string | null;
  } = {};

  if (Object.prototype.hasOwnProperty.call(fields, 'firstName')) {
    data.firstName = validateProfileName(fields.firstName, 'firstName');
  }

  if (Object.prototype.hasOwnProperty.call(fields, 'lastName')) {
    data.lastName = validateProfileName(fields.lastName, 'lastName');
  }

  return prisma.user.update({
    where: { id: userId },
    data,
    select: {
      id: true,
      username: true,
      email: true,
      firstName: true,
      lastName: true,
      language: true,
      avatar: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}
