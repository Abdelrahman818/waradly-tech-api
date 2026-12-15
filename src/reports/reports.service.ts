import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountStatus,
  BrandStatus,
  ContentStatus,
  NotificationCategory,
  Prisma,
  ProductStatus,
  ReportStatus,
  ReportTargetType,
  SupplierStatus,
} from '@prisma/client';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import { CloudinaryService } from '../media/cloudinary.service';
import { MediaPurpose } from '../media/dto/create-upload-signature.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  AttachReportEvidenceDto,
  CreateReportDto,
  ReportsQueryDto,
  UpdateReportDto,
} from './dto/reports.dto';

const reportDetailInclude = {
  reporter: { select: { id: true, fullName: true, email: true } },
  reviewedBy: { select: { id: true, fullName: true } },
  evidence: {
    orderBy: { createdAt: 'asc' },
    include: {
      asset: {
        select: {
          id: true,
          publicId: true,
          resourceType: true,
          deliveryType: true,
          format: true,
          bytes: true,
        },
      },
    },
  },
} satisfies Prisma.ContentReportInclude;

const reportableProductWhere: Prisma.ProductWhereInput = {
  status: ProductStatus.PUBLISHED,
  supplier: {
    is: {
      status: SupplierStatus.APPROVED,
      owner: {
        is: { status: AccountStatus.ACTIVE, deletedAt: null },
      },
    },
  },
  category: { is: { isActive: true } },
  OR: [{ brandId: null }, { brand: { is: { status: BrandStatus.APPROVED } } }],
};

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(user: AuthenticatedUser, input: CreateReportDto) {
    const target = await this.validateTarget(input.targetType, input.targetId);
    if (!target.exists) {
      throw new NotFoundException('Reported content not found or unavailable');
    }
    if (target.ownerUserId === user.id) {
      throw new ForbiddenException('You cannot report your own content');
    }

    try {
      const report = await this.prisma.contentReport.create({
        data: {
          reporterUserId: user.id,
          targetType: input.targetType,
          targetId: input.targetId,
          reason: input.reason.trim(),
          details: input.details?.trim() || null,
        },
        include: reportDetailInclude,
      });
      return this.response('Report submitted', this.serialize(report));
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'You have already submitted a report for this content',
        );
      }
      throw error;
    }
  }

  async addEvidence(
    userId: string,
    reportId: string,
    input: AttachReportEvidenceDto,
  ) {
    const report = await this.prisma.contentReport.findUnique({
      where: { id: reportId },
      select: { id: true, reporterUserId: true, status: true },
    });
    if (!report) {
      throw new NotFoundException('Report not found');
    }
    if (report.reporterUserId !== userId) {
      throw new ForbiddenException('You can only add evidence to your report');
    }
    if (
      report.status === ReportStatus.ACTIONED ||
      report.status === ReportStatus.REJECTED
    ) {
      throw new ConflictException(
        'Evidence cannot be added to a completed report',
      );
    }

    const asset = await this.prisma.mediaAsset.findFirst({
      where: {
        id: input.assetId,
        ownerUserId: userId,
        purpose: MediaPurpose.REPORT_EVIDENCE,
        deliveryType: 'authenticated',
      },
      select: {
        id: true,
        publicId: true,
        resourceType: true,
        deliveryType: true,
        format: true,
        bytes: true,
      },
    });
    if (!asset) {
      throw new NotFoundException('Private report evidence asset not found');
    }
    try {
      const evidence = await this.prisma.contentReportEvidence.create({
        data: { reportId, assetId: asset.id, uploadedByUserId: userId },
        include: {
          asset: {
            select: {
              id: true,
              publicId: true,
              resourceType: true,
              deliveryType: true,
              format: true,
              bytes: true,
            },
          },
        },
      });
      return this.response(
        'Report evidence added',
        this.serializeEvidence(evidence),
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'This media asset is already attached as evidence',
        );
      }
      throw error;
    }
  }

  async listAdmin(query: ReportsQueryDto) {
    const where: Prisma.ContentReportWhereInput = query.status
      ? { status: query.status }
      : {};
    const [reports, total] = await this.prisma.$transaction([
      this.prisma.contentReport.findMany({
        where,
        include: {
          reporter: { select: { id: true, fullName: true } },
          _count: { select: { evidence: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.contentReport.count({ where }),
    ]);
    return this.paginated('Admin reports retrieved', reports, query, total);
  }

  async getAdmin(reportId: string) {
    const report = await this.prisma.contentReport.findUnique({
      where: { id: reportId },
      include: reportDetailInclude,
    });
    if (!report) {
      throw new NotFoundException('Report not found');
    }
    return this.response('Report retrieved', this.serialize(report));
  }

  async update(adminUserId: string, reportId: string, input: UpdateReportDto) {
    if (
      (input.status === ReportStatus.ACTIONED ||
        input.status === ReportStatus.REJECTED) &&
      !input.resolutionNote?.trim()
    ) {
      throw new BadRequestException(
        'A resolution note is required for completed reports',
      );
    }
    const current = await this.prisma.contentReport.findUnique({
      where: { id: reportId },
      select: { id: true, reporterUserId: true, status: true },
    });
    if (!current) {
      throw new NotFoundException('Report not found');
    }

    const updated = await this.prisma.$transaction(async (transaction) => {
      const changed = await transaction.contentReport.updateMany({
        where: { id: reportId, status: current.status },
        data: {
          status: input.status,
          resolutionNote: input.resolutionNote?.trim() || null,
          reviewedByUserId: adminUserId,
          reviewedAt: new Date(),
        },
      });
      if (changed.count !== 1) {
        throw new ConflictException(
          'Report status changed; reload the report before retrying',
        );
      }
      const result = await transaction.contentReport.findUniqueOrThrow({
        where: { id: reportId },
        include: reportDetailInclude,
      });
      if (current.status !== input.status) {
        await this.notifications.createInTransaction(transaction, {
          recipientUserId: current.reporterUserId,
          category: NotificationCategory.SYSTEM,
          title: 'Report status updated',
          body: `Your report status is now ${input.status.toLowerCase()}.`,
        });
      }
      return result;
    });
    return this.response('Report updated', this.serialize(updated));
  }

  private async validateTarget(targetType: ReportTargetType, targetId: string) {
    switch (targetType) {
      case ReportTargetType.PRODUCT: {
        const product = await this.prisma.product.findFirst({
          where: { id: targetId, ...reportableProductWhere },
          select: { supplier: { select: { ownerUserId: true } } },
        });
        return {
          exists: Boolean(product),
          ownerUserId: product?.supplier.ownerUserId,
        };
      }
      case ReportTargetType.SUPPLIER: {
        const supplier = await this.prisma.supplier.findFirst({
          where: {
            id: targetId,
            status: SupplierStatus.APPROVED,
            owner: {
              is: { status: AccountStatus.ACTIVE, deletedAt: null },
            },
          },
          select: { ownerUserId: true },
        });
        return {
          exists: Boolean(supplier),
          ownerUserId: supplier?.ownerUserId,
        };
      }
      case ReportTargetType.REVIEW: {
        const review = await this.prisma.productReview.findFirst({
          where: {
            id: targetId,
            status: ContentStatus.VISIBLE,
            product: { is: reportableProductWhere },
          },
          select: { userId: true },
        });
        return { exists: Boolean(review), ownerUserId: review?.userId };
      }
      case ReportTargetType.QUESTION: {
        const question = await this.prisma.productQuestion.findFirst({
          where: {
            id: targetId,
            status: ContentStatus.VISIBLE,
            product: { is: reportableProductWhere },
          },
          select: { userId: true },
        });
        return { exists: Boolean(question), ownerUserId: question?.userId };
      }
    }
  }

  private serialize(
    report: Prisma.ContentReportGetPayload<{
      include: typeof reportDetailInclude;
    }>,
  ) {
    return {
      id: report.id,
      targetType: report.targetType,
      targetId: report.targetId,
      reason: report.reason,
      details: report.details,
      status: report.status,
      resolutionNote: report.resolutionNote,
      reporter: report.reporter,
      reviewedBy: report.reviewedBy,
      reviewedAt: report.reviewedAt,
      evidence: report.evidence.map((evidence) =>
        this.serializeEvidence(evidence),
      ),
      createdAt: report.createdAt,
      updatedAt: report.updatedAt,
    };
  }

  private serializeEvidence(evidence: {
    id: string;
    asset: {
      id: string;
      publicId: string;
      resourceType: string;
      deliveryType: string;
      format: string;
      bytes: number;
    };
    createdAt?: Date;
  }) {
    return {
      id: evidence.id,
      assetId: evidence.asset.id,
      format: evidence.asset.format,
      bytes: evidence.asset.bytes,
      downloadUrl: this.cloudinary.createPrivateDownloadUrl(evidence.asset),
      ...(evidence.createdAt ? { createdAt: evidence.createdAt } : {}),
    };
  }

  private response<T>(message: string, data: T) {
    return { success: true, message, data, meta: null };
  }

  private paginated<T>(
    message: string,
    data: T[],
    query: Pick<PaginationQueryDto, 'page' | 'pageSize'>,
    total: number,
  ) {
    return {
      success: true,
      message,
      data,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }
}
