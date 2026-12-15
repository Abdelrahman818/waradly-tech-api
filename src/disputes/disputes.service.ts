import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DisputeStatus,
  NotificationCategory,
  OrderStatus,
  Prisma,
} from '@prisma/client';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { PaginationQueryDto } from '../catalog/dto/pagination-query.dto';
import { CloudinaryService } from '../media/cloudinary.service';
import { MediaPurpose } from '../media/dto/create-upload-signature.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  AttachDisputeEvidenceDto,
  CreateDisputeDto,
  CreateDisputeMessageDto,
  DecideDisputeDto,
  DisputeDecision,
  DisputesQueryDto,
} from './dto/disputes.dto';

const disputeDetailInclude = {
  order: {
    select: {
      id: true,
      orderNumber: true,
      status: true,
      customerId: true,
      supplier: {
        select: { id: true, ownerUserId: true, businessName: true },
      },
    },
  },
  openedBy: { select: { id: true, fullName: true } },
  decidedBy: { select: { id: true, fullName: true } },
  messages: {
    orderBy: { createdAt: 'asc' },
    include: { author: { select: { id: true, fullName: true } } },
  },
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
} satisfies Prisma.OrderDisputeInclude;

@Injectable()
export class DisputesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(user: AuthenticatedUser, query: DisputesQueryDto) {
    const hasOrderPermission = await this.hasOrderPermission(user);
    const where: Prisma.OrderDisputeWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(!hasOrderPermission
        ? {
            order: {
              is: {
                OR: [
                  { customerId: user.id },
                  { supplier: { is: { ownerUserId: user.id } } },
                ],
              },
            },
          }
        : {}),
    };
    const [disputes, total] = await this.prisma.$transaction([
      this.prisma.orderDispute.findMany({
        where,
        include: {
          order: {
            select: {
              orderNumber: true,
              status: true,
              supplier: { select: { businessName: true } },
            },
          },
          openedBy: { select: { id: true, fullName: true } },
        },
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.orderDispute.count({ where }),
    ]);
    return this.paginated('Disputes retrieved', disputes, query, total);
  }

  async open(
    user: AuthenticatedUser,
    orderNumber: string,
    input: CreateDisputeDto,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { orderNumber },
      select: {
        id: true,
        status: true,
        customerId: true,
        supplier: { select: { ownerUserId: true, businessName: true } },
      },
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }
    if (
      order.customerId !== user.id &&
      order.supplier.ownerUserId !== user.id
    ) {
      throw new ForbiddenException(
        'Only the customer or supplier on this order can open a dispute',
      );
    }
    if (order.status === OrderStatus.PENDING) {
      throw new ConflictException(
        'A dispute can only be opened after the supplier confirms the order',
      );
    }

    try {
      const dispute = await this.prisma.$transaction(async (transaction) => {
        const created = await transaction.orderDispute.create({
          data: {
            orderId: order.id,
            openedByUserId: user.id,
            reason: input.reason.trim(),
            details: input.details?.trim() || null,
            messages: {
              create: { authorUserId: user.id, body: input.reason.trim() },
            },
          },
          include: disputeDetailInclude,
        });
        for (const recipientUserId of this.participants(order, user.id)) {
          await this.notifications.createInTransaction(transaction, {
            recipientUserId,
            category: NotificationCategory.ORDER,
            title: 'Order dispute opened',
            body: `A dispute was opened for order ${orderNumber}.`,
          });
        }
        return created;
      });
      return this.response('Order dispute opened', this.serialize(dispute));
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('A dispute already exists for this order');
      }
      throw error;
    }
  }

  async get(user: AuthenticatedUser, disputeId: string) {
    await this.requireAccess(user, disputeId);
    const dispute = await this.prisma.orderDispute.findUnique({
      where: { id: disputeId },
      include: disputeDetailInclude,
    });
    if (!dispute) {
      throw new NotFoundException('Dispute not found');
    }
    return this.response('Dispute retrieved', this.serialize(dispute));
  }

  async addMessage(
    user: AuthenticatedUser,
    disputeId: string,
    input: CreateDisputeMessageDto,
  ) {
    const { dispute, hasOrderPermission } = await this.requireAccess(
      user,
      disputeId,
    );
    if (
      !hasOrderPermission &&
      dispute.status !== DisputeStatus.OPEN &&
      dispute.status !== DisputeStatus.IN_REVIEW
    ) {
      throw new ConflictException(
        'Messages can only be added to an active dispute',
      );
    }
    const message = await this.prisma.$transaction(async (transaction) => {
      const created = await transaction.disputeMessage.create({
        data: { disputeId, authorUserId: user.id, body: input.body.trim() },
        include: { author: { select: { id: true, fullName: true } } },
      });
      await transaction.orderDispute.update({
        where: { id: disputeId },
        data: { updatedAt: new Date() },
      });
      for (const recipientUserId of this.participants(dispute.order, user.id)) {
        await this.notifications.createInTransaction(transaction, {
          recipientUserId,
          category: NotificationCategory.ORDER,
          title: 'New order dispute message',
          body: `A new message was added to the dispute for order ${dispute.order.orderNumber}.`,
        });
      }
      return created;
    });
    return this.response('Dispute message added', message);
  }

  async addEvidence(
    user: AuthenticatedUser,
    disputeId: string,
    input: AttachDisputeEvidenceDto,
  ) {
    const { dispute } = await this.requireAccess(user, disputeId);
    if (
      dispute.status !== DisputeStatus.OPEN &&
      dispute.status !== DisputeStatus.IN_REVIEW
    ) {
      throw new ConflictException(
        'Evidence can only be added to an active dispute',
      );
    }
    const asset = await this.prisma.mediaAsset.findFirst({
      where: {
        id: input.assetId,
        ownerUserId: user.id,
        purpose: MediaPurpose.DISPUTE_EVIDENCE,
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
      throw new NotFoundException('Private dispute evidence asset not found');
    }
    try {
      const evidence = await this.prisma.disputeEvidence.create({
        data: {
          disputeId,
          assetId: asset.id,
          uploadedByUserId: user.id,
        },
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
        'Dispute evidence added',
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

  async listAdmin(query: DisputesQueryDto) {
    const where: Prisma.OrderDisputeWhereInput = query.status
      ? { status: query.status }
      : {};
    const [disputes, total] = await this.prisma.$transaction([
      this.prisma.orderDispute.findMany({
        where,
        include: {
          order: {
            select: {
              orderNumber: true,
              status: true,
              supplier: { select: { businessName: true } },
            },
          },
          openedBy: { select: { id: true, fullName: true } },
        },
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.orderDispute.count({ where }),
    ]);
    return this.paginated('Admin disputes retrieved', disputes, query, total);
  }

  async getAdmin(disputeId: string) {
    const dispute = await this.prisma.orderDispute.findUnique({
      where: { id: disputeId },
      include: disputeDetailInclude,
    });
    if (!dispute) {
      throw new NotFoundException('Dispute not found');
    }
    return this.response('Dispute retrieved', this.serialize(dispute));
  }

  async decide(
    user: AuthenticatedUser,
    disputeId: string,
    input: DecideDisputeDto,
  ) {
    const current = await this.prisma.orderDispute.findUnique({
      where: { id: disputeId },
      select: {
        id: true,
        status: true,
        order: {
          select: {
            orderNumber: true,
            customerId: true,
            supplier: { select: { ownerUserId: true } },
          },
        },
      },
    });
    if (!current) {
      throw new NotFoundException('Dispute not found');
    }
    if (
      current.status !== DisputeStatus.OPEN &&
      current.status !== DisputeStatus.IN_REVIEW
    ) {
      throw new ConflictException('This dispute has already been decided');
    }
    const status =
      input.decision === DisputeDecision.RESOLVE
        ? DisputeStatus.RESOLVED
        : DisputeStatus.REJECTED;
    const decidedAt = new Date();
    const updated = await this.prisma.$transaction(async (transaction) => {
      const changed = await transaction.orderDispute.updateMany({
        where: {
          id: disputeId,
          status: { in: [DisputeStatus.OPEN, DisputeStatus.IN_REVIEW] },
        },
        data: {
          status,
          resolution: input.resolution.trim(),
          decidedByUserId: user.id,
          decidedAt,
        },
      });
      if (changed.count !== 1) {
        throw new ConflictException('The dispute was already decided');
      }
      for (const recipientUserId of this.participants(current.order, user.id)) {
        await this.notifications.createInTransaction(transaction, {
          recipientUserId,
          category: NotificationCategory.ORDER,
          title: 'Order dispute decision',
          body: `The dispute for order ${current.order.orderNumber} was ${status.toLowerCase()}.`,
        });
      }
      return transaction.orderDispute.findUniqueOrThrow({
        where: { id: disputeId },
        select: { id: true, status: true, resolution: true, decidedAt: true },
      });
    });
    return this.response('Dispute decision recorded', updated);
  }

  private async requireAccess(user: AuthenticatedUser, disputeId: string) {
    const dispute = await this.prisma.orderDispute.findUnique({
      where: { id: disputeId },
      select: {
        id: true,
        status: true,
        openedByUserId: true,
        order: {
          select: {
            orderNumber: true,
            customerId: true,
            supplier: { select: { ownerUserId: true } },
          },
        },
      },
    });
    if (!dispute) {
      throw new NotFoundException('Dispute not found');
    }
    const isParticipant =
      dispute.openedByUserId === user.id ||
      dispute.order.customerId === user.id ||
      dispute.order.supplier.ownerUserId === user.id;
    if (isParticipant) {
      return { dispute, hasOrderPermission: false };
    }
    const hasOrderPermission = await this.hasOrderPermission(user);
    if (!hasOrderPermission) {
      throw new ForbiddenException('You cannot access this dispute');
    }
    return { dispute, hasOrderPermission: true };
  }

  private async hasOrderPermission(user: AuthenticatedUser) {
    if (user.isSuperAdmin) {
      return true;
    }
    const assignments = await this.prisma.adminUserRole.findMany({
      where: { userId: user.id },
      select: {
        role: {
          select: {
            permissions: {
              select: { permission: { select: { key: true } } },
            },
          },
        },
      },
    });
    return assignments.some((assignment) =>
      assignment.role.permissions.some(
        ({ permission }) => permission.key === 'orders.manage',
      ),
    );
  }

  private participants(
    order: {
      customerId: string | null;
      supplier: { ownerUserId: string };
    },
    excludeUserId: string,
  ) {
    return [
      ...new Set(
        [order.customerId, order.supplier.ownerUserId].filter(
          (id): id is string => id !== null && id !== excludeUserId,
        ),
      ),
    ];
  }

  private serialize(
    dispute: Prisma.OrderDisputeGetPayload<{
      include: typeof disputeDetailInclude;
    }>,
  ) {
    return {
      id: dispute.id,
      reason: dispute.reason,
      details: dispute.details,
      status: dispute.status,
      resolution: dispute.resolution,
      decidedBy: dispute.decidedBy,
      decidedAt: dispute.decidedAt,
      order: {
        orderNumber: dispute.order.orderNumber,
        status: dispute.order.status,
        supplier: dispute.order.supplier.businessName,
      },
      openedBy: dispute.openedBy,
      messages: dispute.messages.map((message) => ({
        id: message.id,
        body: message.body,
        author: message.author,
        createdAt: message.createdAt,
      })),
      evidence: dispute.evidence.map((evidence) =>
        this.serializeEvidence(evidence),
      ),
      createdAt: dispute.createdAt,
      updatedAt: dispute.updatedAt,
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
