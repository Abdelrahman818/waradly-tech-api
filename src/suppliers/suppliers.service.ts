import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, SupplierStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  SupplierApplicationDto,
  UpdateSupplierApplicationDto,
  UpdateSupplierProfileDto,
} from './dto/supplier.dto';

const supplierApplicationSelect = {
  id: true,
  businessName: true,
  username: true,
  description: true,
  governorate: true,
  city: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.SupplierSelect;

const supplierProfileSelect = {
  id: true,
  businessName: true,
  username: true,
  description: true,
  logoUrl: true,
  governorate: true,
  city: true,
  status: true,
  isVerified: true,
  verifiedUntil: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.SupplierSelect;

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  async createApplication(userId: string, input: SupplierApplicationDto) {
    const activeApplication = await this.prisma.supplier.findFirst({
      where: {
        ownerUserId: userId,
        status: {
          in: [
            SupplierStatus.PENDING,
            SupplierStatus.APPROVED,
            SupplierStatus.SUSPENDED,
          ],
        },
      },
      select: { id: true, status: true },
    });
    if (activeApplication) {
      throw new ConflictException(
        'An active supplier application or profile already exists',
      );
    }

    const rejectedApplication = await this.prisma.supplier.findFirst({
      where: { ownerUserId: userId, status: SupplierStatus.REJECTED },
      orderBy: { updatedAt: 'desc' },
      select: { id: true },
    });
    const data = {
      ...this.applicationData(input),
      businessName: input.businessName.trim(),
      username:
        input.username?.trim() ||
        this.generatedUsername(input.businessName, userId),
    };

    try {
      const supplier = rejectedApplication
        ? await this.prisma.supplier.update({
            where: { id: rejectedApplication.id },
            data: { ...data, status: SupplierStatus.PENDING },
            select: supplierApplicationSelect,
          })
        : await this.prisma.supplier.create({
            data: {
              ...data,
              ownerUserId: userId,
              status: SupplierStatus.PENDING,
            },
            select: supplierApplicationSelect,
          });

      return this.response('Supplier application submitted', supplier);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Supplier username is already in use');
      }

      throw error;
    }
  }

  async getApplication(userId: string) {
    const supplier = await this.prisma.supplier.findFirst({
      where: { ownerUserId: userId },
      orderBy: { updatedAt: 'desc' },
      select: supplierApplicationSelect,
    });
    if (!supplier) {
      throw new NotFoundException('Supplier application not found');
    }

    return this.response('Supplier application retrieved', supplier);
  }

  async updateApplication(userId: string, input: UpdateSupplierApplicationDto) {
    const supplier = await this.prisma.supplier.findFirst({
      where: { ownerUserId: userId, status: SupplierStatus.PENDING },
      orderBy: { updatedAt: 'desc' },
      select: { id: true },
    });
    if (!supplier) {
      throw new NotFoundException('Pending supplier application not found');
    }

    try {
      const updated = await this.prisma.supplier.update({
        where: { id: supplier.id },
        data: this.applicationData(input),
        select: supplierApplicationSelect,
      });

      return this.response('Supplier application updated', updated);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Supplier username is already in use');
      }

      throw error;
    }
  }

  async getProfile(userId: string) {
    const supplier = await this.prisma.supplier.findFirst({
      where: { ownerUserId: userId, status: SupplierStatus.APPROVED },
      select: supplierProfileSelect,
    });
    if (!supplier) {
      throw new NotFoundException('Supplier profile not found');
    }

    return this.response(
      'Supplier profile retrieved',
      this.withCurrentVerificationStatus(supplier),
    );
  }

  async updateProfile(userId: string, input: UpdateSupplierProfileDto) {
    const supplier = await this.prisma.supplier.findFirst({
      where: { ownerUserId: userId, status: SupplierStatus.APPROVED },
      select: { id: true },
    });
    if (!supplier) {
      throw new NotFoundException('Approved supplier profile not found');
    }

    try {
      const updated = await this.prisma.supplier.update({
        where: { id: supplier.id },
        data: this.applicationData(input),
        select: supplierProfileSelect,
      });

      return this.response(
        'Supplier profile updated',
        this.withCurrentVerificationStatus(updated),
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Supplier username is already in use');
      }

      throw error;
    }
  }

  private applicationData(input: {
    businessName?: string;
    username?: string;
    description?: string;
    governorate?: string;
    city?: string;
  }): {
    businessName?: string;
    username?: string;
    description?: string | null;
    governorate?: string | null;
    city?: string | null;
  } {
    return {
      ...(input.businessName !== undefined
        ? { businessName: input.businessName.trim() }
        : {}),
      ...(input.username !== undefined
        ? { username: input.username.trim() }
        : {}),
      ...(input.description !== undefined
        ? { description: input.description.trim() || null }
        : {}),
      ...(input.governorate !== undefined
        ? { governorate: input.governorate.trim() || null }
        : {}),
      ...(input.city !== undefined ? { city: input.city.trim() || null } : {}),
    };
  }

  private generatedUsername(businessName: string, userId: string) {
    const slug =
      businessName
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'store';
    const suffix = userId.replace(/[^a-z0-9]/gi, '').toLowerCase();
    const prefix = slug.slice(0, 40 - suffix.length - 1) || 's';
    return `${prefix}-${suffix}`;
  }

  private withCurrentVerificationStatus<
    T extends { isVerified: boolean; verifiedUntil: Date | null },
  >(supplier: T) {
    return {
      ...supplier,
      isVerified:
        supplier.isVerified &&
        supplier.verifiedUntil !== null &&
        supplier.verifiedUntil > new Date(),
    };
  }

  private response<T>(message: string, data: T) {
    return { success: true, message, data, meta: null };
  }
}
