import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, SupplierVerificationStatus } from '@prisma/client';
import { CloudinaryService } from '../media/cloudinary.service';
import { MediaPurpose } from '../media/dto/create-upload-signature.dto';
import { PrismaService } from '../prisma/prisma.service';
import {
  AdminSupplierVerificationQueryDto,
  CreateSupplierVerificationDto,
  DecideSupplierVerificationDto,
  RevokeSupplierVerificationDto,
} from './dto/supplier-verification.dto';

const supplierVerificationSelect = {
  id: true,
  documentType: true,
  status: true,
  reviewedAt: true,
  reviewReason: true,
  revokedAt: true,
  revocationReason: true,
  createdAt: true,
  updatedAt: true,
  documentAsset: {
    select: { id: true, format: true, bytes: true, createdAt: true },
  },
} satisfies Prisma.SupplierVerificationSelect;

const adminVerificationInclude = {
  supplier: {
    select: {
      id: true,
      businessName: true,
      username: true,
      status: true,
      isVerified: true,
      verifiedUntil: true,
    },
  },
  documentAsset: {
    select: {
      id: true,
      publicId: true,
      resourceType: true,
      deliveryType: true,
      format: true,
      bytes: true,
      createdAt: true,
    },
  },
  reviewedBy: { select: { id: true, fullName: true } },
  revokedBy: { select: { id: true, fullName: true } },
} satisfies Prisma.SupplierVerificationInclude;

type AdminVerification = Prisma.SupplierVerificationGetPayload<{
  include: typeof adminVerificationInclude;
}>;

@Injectable()
export class SupplierVerificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  async create(userId: string, input: CreateSupplierVerificationDto) {
    const supplier = await this.requireSupplier(userId);
    const asset = await this.prisma.mediaAsset.findFirst({
      where: {
        id: input.documentAssetId,
        ownerUserId: userId,
        purpose: MediaPurpose.VERIFICATION_DOCUMENT,
        resourceType: { in: ['image', 'raw'] },
        deliveryType: 'authenticated',
        supplierVerification: null,
      },
      select: { id: true },
    });
    if (!asset) {
      throw new BadRequestException(
        'An unused private verification document owned by this user is required',
      );
    }

    try {
      const verification = await this.prisma.supplierVerification.create({
        data: {
          supplierId: supplier.id,
          documentAssetId: asset.id,
          documentType: 'NATIONAL_ID',
        },
        select: supplierVerificationSelect,
      });
      return this.response('Supplier verification submitted', verification);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A verification is already pending or approved, or the document is already in use',
        );
      }
      throw error;
    }
  }

  async listSupplier(userId: string, page: number, pageSize: number) {
    const supplier = await this.requireSupplier(userId);
    const [verifications, total] = await Promise.all([
      this.prisma.supplierVerification.findMany({
        where: { supplierId: supplier.id },
        select: supplierVerificationSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.supplierVerification.count({
        where: { supplierId: supplier.id },
      }),
    ]);

    return this.response('Supplier verifications retrieved', verifications, {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    });
  }

  async getSupplier(userId: string, verificationId: string) {
    const supplier = await this.requireSupplier(userId);
    const verification = await this.prisma.supplierVerification.findFirst({
      where: { id: verificationId, supplierId: supplier.id },
      select: supplierVerificationSelect,
    });
    if (!verification) {
      throw new NotFoundException('Supplier verification not found');
    }
    return this.response('Supplier verification retrieved', verification);
  }

  async listAdmin(query: AdminSupplierVerificationQueryDto) {
    const where: Prisma.SupplierVerificationWhereInput = query.status
      ? { status: query.status }
      : {};
    const [verifications, total] = await Promise.all([
      this.prisma.supplierVerification.findMany({
        where,
        include: adminVerificationInclude,
        orderBy: [{ status: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.supplierVerification.count({ where }),
    ]);
    return this.response(
      'Supplier verifications retrieved',
      verifications.map((verification) => this.toAdminResponse(verification)),
      {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    );
  }

  async getAdmin(verificationId: string) {
    const verification = await this.prisma.supplierVerification.findUnique({
      where: { id: verificationId },
      include: adminVerificationInclude,
    });
    if (!verification) {
      throw new NotFoundException('Supplier verification not found');
    }
    return this.response(
      'Supplier verification retrieved',
      this.toAdminResponse(verification),
    );
  }

  async createDocumentAccess(verificationId: string) {
    const verification = await this.prisma.supplierVerification.findUnique({
      where: { id: verificationId },
      include: { documentAsset: true },
    });
    if (!verification) {
      throw new NotFoundException('Supplier verification not found');
    }
    const url = this.cloudinary.createPrivateDownloadUrl(
      verification.documentAsset,
    );
    return this.response('Private document access created', {
      url,
      expiresInSeconds: 300,
    });
  }

  async decide(
    verificationId: string,
    reviewerUserId: string,
    input: DecideSupplierVerificationDto,
  ) {
    const reason = input.reason?.trim();
    if (!input.approved && !reason) {
      throw new BadRequestException('A rejection reason is required');
    }

    await this.prisma.$transaction(async (transaction) => {
      const verification = await transaction.supplierVerification.findUnique({
        where: { id: verificationId },
        select: { id: true, supplierId: true, status: true },
      });
      if (!verification) {
        throw new NotFoundException('Supplier verification not found');
      }
      if (verification.status !== SupplierVerificationStatus.PENDING) {
        throw new ConflictException('Supplier verification is not pending');
      }

      await transaction.$queryRaw`
        SELECT id FROM suppliers WHERE id = ${verification.supplierId}::uuid FOR UPDATE
      `;
      const status = input.approved
        ? SupplierVerificationStatus.APPROVED
        : SupplierVerificationStatus.REJECTED;
      const updated = await transaction.supplierVerification.updateMany({
        where: {
          id: verification.id,
          status: SupplierVerificationStatus.PENDING,
        },
        data: {
          status,
          reviewedByUserId: reviewerUserId,
          reviewedAt: new Date(),
          reviewReason: input.approved ? reason || null : reason,
        },
      });
      if (updated.count !== 1) {
        throw new ConflictException(
          'Supplier verification was already reviewed',
        );
      }

      await transaction.supplier.update({
        where: { id: verification.supplierId },
        data: { isVerified: false, verifiedUntil: null },
      });
    });

    return this.getAdmin(verificationId);
  }

  async revoke(
    verificationId: string,
    reviewerUserId: string,
    input: RevokeSupplierVerificationDto,
  ) {
    const reason = input.reason.trim();
    if (!reason) {
      throw new BadRequestException('A revocation reason is required');
    }

    await this.prisma.$transaction(async (transaction) => {
      const verification = await transaction.supplierVerification.findUnique({
        where: { id: verificationId },
        select: { id: true, supplierId: true, status: true },
      });
      if (!verification) {
        throw new NotFoundException('Supplier verification not found');
      }
      if (verification.status !== SupplierVerificationStatus.APPROVED) {
        throw new ConflictException(
          'Only approved verification can be revoked',
        );
      }

      await transaction.$queryRaw`
        SELECT id FROM suppliers WHERE id = ${verification.supplierId}::uuid FOR UPDATE
      `;
      const updated = await transaction.supplierVerification.updateMany({
        where: {
          id: verification.id,
          status: SupplierVerificationStatus.APPROVED,
        },
        data: {
          status: SupplierVerificationStatus.REVOKED,
          revokedByUserId: reviewerUserId,
          revokedAt: new Date(),
          revocationReason: reason,
        },
      });
      if (updated.count !== 1) {
        throw new ConflictException(
          'Supplier verification was already changed',
        );
      }
      await transaction.supplier.update({
        where: { id: verification.supplierId },
        data: { isVerified: false, verifiedUntil: null },
      });
    });

    return this.getAdmin(verificationId);
  }

  private async requireSupplier(userId: string) {
    const supplier = await this.prisma.supplier.findFirst({
      where: { ownerUserId: userId },
      orderBy: { updatedAt: 'desc' },
      select: { id: true },
    });
    if (!supplier) {
      throw new NotFoundException('Supplier profile not found');
    }
    return supplier;
  }

  private toAdminResponse(verification: AdminVerification) {
    const { documentAsset, supplier, ...data } = verification;
    return {
      ...data,
      supplier: {
        ...supplier,
        isVerified:
          supplier.isVerified &&
          supplier.verifiedUntil !== null &&
          supplier.verifiedUntil > new Date(),
      },
      document: {
        id: documentAsset.id,
        format: documentAsset.format,
        bytes: documentAsset.bytes,
        createdAt: documentAsset.createdAt,
      },
    };
  }

  private response<T>(message: string, data: T, meta: unknown = null) {
    return { success: true, message, data, meta };
  }
}
