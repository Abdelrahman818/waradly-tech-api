import { Injectable } from '@nestjs/common';
import { AccountStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async updateCurrentUser(user: AuthenticatedUser, input: UpdateUserDto) {
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.preferredLanguage !== undefined
          ? { preferredLanguage: input.preferredLanguage }
          : {}),
      },
    });

    return this.toPublicUser(updated);
  }

  async closeCurrentUser(user: AuthenticatedUser) {
    await this.prisma.$transaction(async (transaction) => {
      await transaction.customerProfile.updateMany({
        where: { userId: user.id },
        data: {
          governorate: null,
          city: null,
          streetAddress: null,
          deliveryNotes: null,
        },
      });
      await transaction.user.update({
        where: { id: user.id },
        data: {
          status: AccountStatus.CLOSED,
          deletedAt: new Date(),
          email: null,
          phone: null,
          fullName: null,
        },
      });
    });

    return {
      success: true,
      message: 'Account closed',
      data: { status: AccountStatus.CLOSED },
      meta: null,
    };
  }

  private toPublicUser(user: AuthenticatedUser) {
    return {
      success: true,
      message: 'User updated',
      data: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        fullName: user.fullName,
        preferredLanguage: user.preferredLanguage,
      },
      meta: null,
    };
  }
}
