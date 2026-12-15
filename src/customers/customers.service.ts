import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { UpdateCustomerProfileDto } from './dto/update-customer-profile.dto';

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(user: AuthenticatedUser) {
    const profile = await this.prisma.customerProfile
      .upsert({
        where: { userId: user.id },
        create: { userId: user.id },
        update: {},
      })
      .catch(async (error: unknown) => {
        if (!this.isUniqueConstraintError(error)) {
          throw error;
        }
        const existing = await this.prisma.customerProfile.findUnique({
          where: { userId: user.id },
        });
        if (!existing) {
          throw error;
        }
        return existing;
      });

    return this.toResponse(profile, 'Customer profile retrieved');
  }

  async updateProfile(
    user: AuthenticatedUser,
    input: UpdateCustomerProfileDto,
  ) {
    const changes = {
      ...(input.governorate !== undefined
        ? { governorate: input.governorate }
        : {}),
      ...(input.city !== undefined ? { city: input.city } : {}),
      ...(input.streetAddress !== undefined
        ? { streetAddress: input.streetAddress }
        : {}),
      ...(input.deliveryNotes !== undefined
        ? { deliveryNotes: input.deliveryNotes }
        : {}),
    };
    const profile = await this.prisma.customerProfile
      .upsert({
        where: { userId: user.id },
        create: { userId: user.id, ...changes },
        update: changes,
      })
      .catch((error: unknown) => {
        if (!this.isUniqueConstraintError(error)) {
          throw error;
        }
        return this.prisma.customerProfile.update({
          where: { userId: user.id },
          data: changes,
        });
      });

    return this.toResponse(profile, 'Customer profile updated');
  }

  private isUniqueConstraintError(error: unknown) {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    );
  }

  private toResponse(
    profile: {
      id: string;
      governorate: string | null;
      city: string | null;
      streetAddress: string | null;
      deliveryNotes: string | null;
    },
    message: string,
  ) {
    return {
      success: true,
      message,
      data: {
        id: profile.id,
        governorate: profile.governorate,
        city: profile.city,
        streetAddress: profile.streetAddress,
        deliveryNotes: profile.deliveryNotes,
      },
      meta: null,
    };
  }
}
